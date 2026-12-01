import { createRng } from "@/shared/sim/rng";
import { Deadline, encodeGrpcTimeout } from "@/snippets/deadline-propagation/deadline";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): two runs of the same chain, side by side.
 * - Start: 20 requests/s go client > A > B > C with timeout 600 ms. Every hop answers fast.
 * - Event: from 2 s to 5 s, C becomes 10x slower and its queue grows.
 * - Notice: without propagation C keeps all workers busy on requests the client gave up on
 *   (the wasted-work counter climbs). With grpc-timeout forwarded, C drops expired requests
 *   from its queue and stops work at the deadline, so wasted work stays near zero.
 */

/**
 * Deadline propagation simulation: a client sends requests at a steady rate through a chain
 * of three services, A > B > C. With propagation on, every hop builds its deadline with
 * Deadline from the TypeScript example and forwards what is left, so the stage shows what that
 * code does.
 *
 * Model rules (one tick is 10 ms):
 * - Each hop has `workers` and a FIFO queue of at most QUEUE_LIMIT requests (beyond it the
 *   request is rejected). A hop works on a request for about `workMs` (75% to 125%), then calls
 *   the next hop. Workers are not held while waiting for the next hop (asynchronous calls).
 * - Every network leg takes NETWORK_MS. The reply from C travels back three legs to the client.
 * - The client gives up at `timeoutMs` after sending. Without propagation the services never
 *   learn this: they work on whatever they dequeue.
 * - With propagation, the deadline travels as `grpc-timeout` (time left, minus `reserveMs` per
 *   outgoing call) or as an absolute timestamp. A hop drops a request whose deadline has passed
 *   when it reaches the head of the queue, stops work when the deadline passes during work, and
 *   does not call the next hop when nothing is left.
 * - C's clock can be off by `clockSkewMs` (positive: ahead). The client, A and B agree.
 * - Wasted work: worker time spent on a request after its client gave up.
 */

export const TICK_MS = 10;
export const NETWORK_MS = 10;
export const QUEUE_LIMIT = 300;
export const HOPS = ["A", "B", "C"] as const;
export type HopName = (typeof HOPS)[number];

export interface HopParams {
  /** Median time a hop works on one request. */
  readonly workMs: number;
  /** Requests a hop works on at once. */
  readonly workers: number;
}

export type DeadlineHeader = "grpc-timeout" | "absolute";

export interface SimulationParams {
  /** The client's timeout, sent to A as the first `grpc-timeout`. */
  readonly timeoutMs: number;
  /** Forward the deadline down the chain (gRPC with a context; Envoy respect_expected_rq_timeout). */
  readonly propagate: boolean;
  /** How the deadline travels: time left (grpc-timeout) or an absolute timestamp. */
  readonly header: DeadlineHeader;
  /** Kept back from every outgoing timeout for the network and handling the reply. */
  readonly reserveMs: number;
  /** How far C's clock is ahead of the others (negative: behind). */
  readonly clockSkewMs: number;
  readonly requestsPerSecond: number;
  readonly hops: readonly [HopParams, HopParams, HopParams];
}

/** The parameter names the stage labels with. */
export const CONFIG_NAMES = {
  timeoutMs: "timeout",
  propagate: "respect_expected_rq_timeout",
  header: "grpc-timeout",
  reserveMs: "grpc_timeout_header_offset",
  clockSkewMs: "clock skew",
} as const satisfies Partial<Record<keyof SimulationParams, string>>;

/** C slows down by this factor while the fault lasts. 1 is healthy. */
export interface Fault {
  readonly slowFactor: number;
}

export const HEALTHY: Fault = { slowFactor: 1 };

export type Stage = "transit" | "queued" | "working" | "returning";

/** A request somewhere in the chain. */
export interface Call {
  readonly id: number;
  readonly sentAt: number;
  /** When the client gives up, on the true clock. */
  readonly clientDeadline: number;
  /** The hop the request is at or travelling to (0 = A). */
  hop: number;
  stage: Stage;
  /** When the current transit, work or return ends. */
  endsAt: number;
  /** The header value the request travels with, for labels (e.g. "540m"). */
  header: string | null;
  /** The deadline at the current hop, on that hop's clock. Null without propagation. */
  deadline: Deadline | null;
  /** Raw deadline value in flight while in transit. */
  sentDeadline: number | null;
  /** The client has already given up. */
  abandoned: boolean;
}

export interface HopCounters {
  /** Requests that finished work here. */
  completed: number;
  /** Requests dropped from the queue because their deadline had passed (no work done). */
  dropped: number;
  /** Requests whose work stopped when the deadline passed. */
  cancelled: number;
  /** Requests turned away because the queue was full. */
  rejected: number;
  /** Worker time spent after the client gave up, in ms. */
  wastedMs: number;
  /** All worker time spent, in ms. */
  busyMs: number;
}

export interface ClientCounters {
  success: number;
  /** The client gave up at timeoutMs. */
  timedOut: number;
  /** Replies that came back after the client gave up. */
  lateReplies: number;
}

function emptyHop(): HopCounters {
  return { completed: 0, dropped: 0, cancelled: 0, rejected: 0, wastedMs: 0, busyMs: 0 };
}

export class DeadlineSimulation {
  now = 0;
  /** Requests in transit or returning. */
  readonly moving: Call[] = [];
  readonly queues: Call[][] = [[], [], []];
  readonly working: Call[][] = [[], [], []];
  readonly hopCounters: HopCounters[] = [emptyHop(), emptyHop(), emptyHop()];
  readonly client: ClientCounters = { success: 0, timedOut: 0, lateReplies: 0 };
  /** Requests the client is still waiting for. */
  readonly waiting = new Set<Call>();
  private nextSendAt = 0;
  private nextId = 1;
  private readonly random: () => number;

  constructor(
    readonly params: SimulationParams,
    seed = 1,
  ) {
    this.random = createRng(seed);
  }

  /** Each hop's clock. Only C can be skewed. */
  localNow(hop: number): number {
    return hop === 2 ? this.now + this.params.clockSkewMs : this.now;
  }

  get wastedMs(): number {
    return this.hopCounters.reduce((sum, hop) => sum + hop.wastedMs, 0);
  }

  /** Moves the clock forward by whole ticks. */
  advance(ms: number, fault: Fault = HEALTHY): void {
    const end = this.now + ms;
    while (this.now + TICK_MS <= end) this.tick(fault);
  }

  private tick(fault: Fault): void {
    this.now += TICK_MS;
    const interval = 1000 / this.params.requestsPerSecond;
    while (this.nextSendAt <= this.now) {
      this.send(this.nextSendAt);
      this.nextSendAt += interval;
    }
    this.moveArrived();
    for (let hop = 0; hop < HOPS.length; hop++) this.runHop(hop, fault);
    for (const call of this.waiting) {
      if (this.now >= call.clientDeadline) {
        call.abandoned = true;
        this.waiting.delete(call);
        this.client.timedOut += 1;
      }
    }
    for (let hop = 0; hop < HOPS.length; hop++) {
      const counters = this.hopCounters[hop]!;
      for (const call of this.working[hop]!) {
        counters.busyMs += TICK_MS;
        if (this.now >= call.clientDeadline) counters.wastedMs += TICK_MS;
      }
    }
  }

  private send(at: number): void {
    const { timeoutMs, propagate, header } = this.params;
    const call: Call = {
      id: this.nextId++,
      sentAt: at,
      clientDeadline: at + timeoutMs,
      hop: 0,
      stage: "transit",
      endsAt: at + NETWORK_MS,
      header: null,
      deadline: null,
      sentDeadline: null,
      abandoned: false,
    };
    if (propagate) {
      if (header === "grpc-timeout") {
        call.header = encodeGrpcTimeout(timeoutMs);
        call.sentDeadline = timeoutMs;
      } else {
        call.header = String(call.clientDeadline);
        call.sentDeadline = call.clientDeadline;
      }
    }
    this.moving.push(call);
    this.waiting.add(call);
  }

  private moveArrived(): void {
    for (const call of [...this.moving]) {
      if (call.endsAt > this.now) continue;
      this.moving.splice(this.moving.indexOf(call), 1);
      if (call.stage === "returning") {
        this.reply(call);
        continue;
      }
      this.arrive(call);
    }
  }

  private arrive(call: Call): void {
    const hop = call.hop;
    if (call.sentDeadline !== null) {
      // Each hop reads the header against its own clock.
      call.deadline =
        this.params.header === "grpc-timeout"
          ? Deadline.fromGrpcTimeout(this.localNow(hop), call.header ?? "0n")
          : Deadline.fromAbsolute(call.sentDeadline);
    }
    const queue = this.queues[hop]!;
    if (queue.length >= QUEUE_LIMIT) {
      this.hopCounters[hop]!.rejected += 1;
      return;
    }
    call.stage = "queued";
    queue.push(call);
  }

  private runHop(hop: number, fault: Fault): void {
    const counters = this.hopCounters[hop]!;
    const working = this.working[hop]!;
    const queue = this.queues[hop]!;
    const local = this.localNow(hop);
    for (const call of [...working]) {
      if (call.endsAt <= this.now) {
        working.splice(working.indexOf(call), 1);
        counters.completed += 1;
        this.forward(call, hop);
      } else if (call.deadline?.expired(local)) {
        working.splice(working.indexOf(call), 1);
        counters.cancelled += 1;
      }
    }
    const { workers, workMs } = this.params.hops[hop]!;
    while (working.length < workers && queue.length > 0) {
      const call = queue.shift()!;
      if (call.deadline?.expired(local)) {
        counters.dropped += 1;
        continue;
      }
      const factor = hop === 2 ? fault.slowFactor : 1;
      const duration = workMs * factor * (0.75 + 0.5 * this.random());
      call.stage = "working";
      call.endsAt = this.now + Math.max(TICK_MS, Math.ceil(duration / TICK_MS) * TICK_MS);
      working.push(call);
    }
  }

  private forward(call: Call, hop: number): void {
    if (hop === HOPS.length - 1) {
      call.stage = "returning";
      call.endsAt = this.now + NETWORK_MS * HOPS.length;
      this.moving.push(call);
      return;
    }
    if (call.deadline) {
      const headers = call.deadline.outgoingHeaders(this.localNow(hop), this.params.reserveMs);
      if (!headers) {
        // Nothing left to send with: the hop answers DEADLINE_EXCEEDED itself.
        this.hopCounters[hop]!.dropped += 1;
        return;
      }
      // An absolute timestamp travels unchanged.
      if (this.params.header === "grpc-timeout") call.header = headers["grpc-timeout"]!;
    }
    call.hop = hop + 1;
    call.stage = "transit";
    call.endsAt = this.now + NETWORK_MS;
    this.moving.push(call);
  }

  private reply(call: Call): void {
    if (call.abandoned) {
      this.client.lateReplies += 1;
      return;
    }
    this.waiting.delete(call);
    this.client.success += 1;
  }

  /** Every request in the chain, for drawing. */
  get calls(): Call[] {
    return [...this.moving, ...this.queues.flat(), ...this.working.flat()];
  }
}

/** The thumbnail: the same chain with and without propagation, C slow from 2 s to 5 s. */
export const THUMBNAIL_SCENARIO = {
  base: {
    timeoutMs: 600,
    propagate: false,
    header: "grpc-timeout",
    reserveMs: 20,
    clockSkewMs: 0,
    requestsPerSecond: 20,
    hops: [
      { workMs: 20, workers: 4 },
      { workMs: 20, workers: 4 },
      { workMs: 40, workers: 4 },
    ],
  },
  periodMs: 8_000,
  /** Shown when motion is reduced: late in the slowdown, the waste gap is wide. */
  stillAtMs: 4_500,
  faultAt: (ms: number): Fault => (ms >= 2000 && ms < 5000 ? { slowFactor: 10 } : HEALTHY),
} as const satisfies {
  base: SimulationParams;
  periodMs: number;
  stillAtMs: number;
  faultAt: (ms: number) => Fault;
};

/** Replays one run of the thumbnail scenario up to `ms`, in 50 ms steps. */
export function replayThumbnail(propagate: boolean, ms: number): DeadlineSimulation {
  const simulation = new DeadlineSimulation({ ...THUMBNAIL_SCENARIO.base, propagate });
  const step = 50;
  while (simulation.now + step <= ms) {
    simulation.advance(step, THUMBNAIL_SCENARIO.faultAt(simulation.now));
  }
  return simulation;
}
