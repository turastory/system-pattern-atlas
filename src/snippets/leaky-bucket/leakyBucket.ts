/**
 * The two leaky buckets, and nginx's mix of them (sources in research/claims/leaky-bucket.tsv).
 *
 * Every class takes `rate` (requests per second, one leaves every 1000 / rate ms) and `burst`
 * (how many requests may be ahead of that rate). With the same rate and burst they accept the
 * same requests; they differ in when an accepted request goes ahead.
 *
 * - LeakyBucketQueue is the leaky bucket as a queue: accepted requests wait in a FIFO and leave
 *   one every 1000 / rate ms, so the output is evenly spaced. At most `burst` wait; the rest are
 *   dropped (uber-go/ratelimit's Take with WithoutSlack, which sleeps until the next slot, is this shape).
 * - LeakyBucketMeter is the leaky bucket as a meter (the ATM Forum's continuous-state leaky
 *   bucket): a counter drains at `rate`, a request conforms when the drained level is at most
 *   `burst` and then adds 1, and a conforming request goes ahead at once.
 * - Gcra is the virtual scheduling form of the same rule (ATM Forum TM 4.0, GCRA(I, L) with
 *   I = 1000 / rate and L = burst x I): it keeps only the theoretical arrival time (TAT).
 *   A token bucket of burst + 1 tokens refilled at `rate` accepts the same requests.
 * - NginxLimitReq follows ngx_http_limit_req_module.c (1.29.3): the meter's level as `excess` in
 *   thousandths of a request, then a delay of (excess - delay) / rate for requests over `delay`
 *   (all of them by default, none with `nodelay`).
 *
 * Time is passed in (ms), so a simulation and a test can step them.
 */

export interface LeakyConfig {
  /** Requests per second (nginx rate=5r/s). */
  readonly rate: number;
  /** Requests allowed ahead of the rate (nginx burst=5). */
  readonly burst: number;
}

export interface Admission {
  readonly allowed: boolean;
  /** When allowed: ms until the request goes ahead. When rejected: ms until one would conform. */
  readonly waitMs: number;
}

const interval = (config: LeakyConfig) => 1000 / config.rate;

export class LeakyBucketQueue {
  /** When each accepted request still in the bucket leaves. */
  private readonly leaving: number[] = [];
  private lastAt: number | undefined;

  constructor(readonly config: LeakyConfig) {}

  /** Requests waiting at `nowMs`, not counting one leaving right now. */
  waiting(nowMs: number): number {
    return this.leaving.filter((at) => at > nowMs).length;
  }

  offer(nowMs: number): Admission {
    while ((this.leaving[0] ?? Infinity) <= nowMs) this.leaving.shift();
    if (this.leaving.length >= this.config.burst) {
      return { allowed: false, waitMs: (this.leaving[0] ?? nowMs) - nowMs };
    }
    const at =
      this.lastAt === undefined ? nowMs : Math.max(nowMs, this.lastAt + interval(this.config));
    this.lastAt = at;
    this.leaving.push(at);
    return { allowed: true, waitMs: at - nowMs };
  }
}

export class LeakyBucketMeter {
  private level = 0;
  private updatedAt = -Infinity;

  constructor(readonly config: LeakyConfig) {}

  /** The counter at `nowMs`, after draining. */
  levelAt(nowMs: number): number {
    return Math.max(0, this.level - ((nowMs - this.updatedAt) * this.config.rate) / 1000);
  }

  offer(nowMs: number): Admission {
    const drained = this.levelAt(nowMs);
    if (drained > this.config.burst) {
      return {
        allowed: false,
        waitMs: Math.ceil(((drained - this.config.burst) * 1000) / this.config.rate),
      };
    }
    this.level = drained + 1;
    this.updatedAt = nowMs;
    return { allowed: true, waitMs: 0 };
  }
}

export class Gcra {
  private tat: number | undefined;

  constructor(readonly config: LeakyConfig) {}

  /** Theoretical arrival time of the next request, or undefined before the first. */
  theoreticalArrival(): number | undefined {
    return this.tat;
  }

  offer(nowMs: number): Admission {
    const increment = interval(this.config);
    const limit = this.config.burst * increment;
    const tat = this.tat ?? nowMs;
    if (tat > nowMs + limit) return { allowed: false, waitMs: Math.ceil(tat - limit - nowMs) };
    this.tat = Math.max(tat, nowMs) + increment;
    return { allowed: true, waitMs: 0 };
  }
}

export interface NginxConfig extends LeakyConfig {
  /** limit_req delay=N: the first N excess requests go ahead without delay; "nodelay" for all. */
  readonly delay?: number | "nodelay";
}

export interface NginxDecision {
  /** pass: at once; delay: after delayMs; reject: limit_req_status (503 unless set). */
  readonly status: "pass" | "delay" | "reject";
  readonly delayMs: number;
}

export class NginxLimitReq {
  /** Thousandths of a request, as nginx stores it. */
  private excess = 0;
  private last: number | undefined;
  private readonly rateMilli: number;

  constructor(readonly config: NginxConfig) {
    this.rateMilli = config.rate * 1000;
  }

  /** Excess requests at `nowMs`, drained at the rate. */
  excessAt(nowMs: number): number {
    if (this.last === undefined) return 0;
    return Math.max(0, this.excess - (this.rateMilli * (nowMs - this.last)) / 1000) / 1000;
  }

  offer(nowMs: number): NginxDecision {
    let excess = 0;
    if (this.last !== undefined) {
      const ms = Math.max(0, nowMs - this.last);
      excess = Math.max(0, this.excess - Math.trunc((this.rateMilli * ms) / 1000) + 1000);
      if (excess > this.config.burst * 1000) return { status: "reject", delayMs: 0 };
      if (ms > 0) this.last = nowMs;
    } else {
      this.last = nowMs;
    }
    this.excess = excess;
    const { delay = 0 } = this.config;
    const free = delay === "nodelay" ? Infinity : delay * 1000;
    if (excess <= free) return { status: "pass", delayMs: 0 };
    return { status: "delay", delayMs: Math.trunc(((excess - free) * 1000) / this.rateMilli) };
  }
}
