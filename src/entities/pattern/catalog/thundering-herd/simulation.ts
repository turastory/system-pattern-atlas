import { createRng } from "@/shared/sim/rng";
import { delayMs, peakPerSecond, type TimerSpread } from "@/snippets/thundering-herd/timer";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the same hourly timer on 60 hosts, two runs.
 * - Start: every host waits for OnCalendar=hourly; the report service handles 10 calls a second.
 * - Event: the clock reaches hh:00:00 and every timer elapses.
 * - Notice: with RandomizedDelaySec=0 all 60 calls land in the same second, the queue fills and
 *   most get 503. With RandomizedDelaySec=12 the same 60 calls trickle in and all succeed.
 */

/**
 * Thundering herd simulation: `hosts` run the same systemd timer (OnCalendar=hourly) that calls
 * one report service. When the calendar time comes, each host waits the delay that delayMs() from
 * the TypeScript example gives it (RandomizedDelaySec=, FixedRandomDelay=) and sends one call.
 *
 * Model rules (one tick is 100 ms; the timer elapses at ELAPSE_MS):
 * - The service serves up to `capacityPerSecond` calls a second, first in, first out.
 * - A call that arrives when `queueLimit` calls are already waiting is rejected (503). Rejected
 *   calls are not retried, so every run carries the same `hosts` calls; only their timing differs.
 * - A served call's latency is the time it waited in the queue plus one tick.
 */

export const TICK_MS = 100;
/** The calendar time (hh:00:00) in simulation time, so the stage shows idle hosts first. */
export const ELAPSE_MS = 1000;
/** systemd unit name the hosts share; with FixedRandomDelay it feeds the per-host hash. */
export const UNIT = "report-upload.timer";

export interface SimulationParams {
  readonly hosts: number;
  /** RandomizedDelaySec= in seconds. */
  readonly randomizedDelaySec: number;
  /** FixedRandomDelay=. */
  readonly fixedRandomDelay: boolean;
  readonly capacityPerSecond: number;
  /** Calls the service lets wait before it rejects new ones. */
  readonly queueLimit: number;
}

/** The names the stage labels the parameters with (systemd options where there is one). */
export const CONFIG_NAMES = {
  randomizedDelaySec: "RandomizedDelaySec",
  fixedRandomDelay: "FixedRandomDelay",
  hosts: "hosts",
  capacityPerSecond: "capacity/s",
  queueLimit: "queue limit",
} as const satisfies Record<keyof SimulationParams, string>;

export const DEFAULT_PARAMS: SimulationParams = {
  hosts: 200,
  randomizedDelaySec: 0,
  fixedRandomDelay: false,
  capacityPerSecond: 20,
  queueLimit: 40,
};

export type HostState = "idle" | "delayed" | "queued" | "served" | "rejected";

export interface Host {
  readonly id: string;
  /** When this host sends its call. */
  readonly sendAt: number;
  state: HostState;
  /** Set when served: time from sending to the answer. */
  latencyMs: number | null;
}

export interface Tick {
  readonly at: number;
  /** Calls that arrived in this tick. */
  readonly arrived: number;
  readonly served: number;
  readonly rejected: number;
  /** Calls waiting at the end of the tick. */
  readonly queued: number;
}

export interface Totals {
  readonly sent: number;
  readonly served: number;
  readonly rejected: number;
  /** Most calls that arrived in one second. */
  readonly peakPerSecond: number;
  readonly maxLatencyMs: number;
  /** When the last call was answered or rejected. */
  readonly doneAt: number;
}

export class ThunderingHerdSimulation {
  now = 0;
  readonly params: SimulationParams;
  readonly hosts: Host[];
  readonly ticks: Tick[] = [];
  private readonly queue: Host[] = [];
  private capacityCredit = 0;
  private doneAt = 0;

  constructor(params: SimulationParams, seed = 1) {
    this.params = { ...params };
    const random = createRng(seed);
    const spread: TimerSpread = {
      randomizedDelaySec: params.randomizedDelaySec,
      fixedRandomDelay: params.fixedRandomDelay,
    };
    this.hosts = Array.from({ length: params.hosts }, (_, index) => {
      const id = `host-${index + 1}`;
      return {
        id,
        sendAt: ELAPSE_MS + delayMs(spread, `${id}/${UNIT}`, random),
        state: "idle",
        latencyMs: null,
      };
    });
  }

  /** Whether the timers have elapsed (the stage shows the clock at hh:00:00). */
  get elapsed(): boolean {
    return this.now >= ELAPSE_MS;
  }

  /** Runs one tick: calls due in it arrive, then the service serves what its capacity allows. */
  step(): Tick {
    const start = this.now;
    const end = start + TICK_MS;
    let arrived = 0;
    let rejected = 0;
    for (const host of this.hosts) {
      if (host.state === "idle" && start >= ELAPSE_MS) host.state = "delayed";
      if ((host.state !== "idle" && host.state !== "delayed") || host.sendAt >= end) continue;
      arrived += 1;
      if (this.queue.length >= this.params.queueLimit) {
        host.state = "rejected";
        rejected += 1;
        this.doneAt = end;
      } else {
        host.state = "queued";
        this.queue.push(host);
      }
    }
    this.capacityCredit += (this.params.capacityPerSecond * TICK_MS) / 1000;
    let served = 0;
    while (this.capacityCredit >= 1 && this.queue.length > 0) {
      const host = this.queue.shift()!;
      host.state = "served";
      host.latencyMs = end - host.sendAt;
      this.capacityCredit -= 1;
      served += 1;
      this.doneAt = end;
    }
    // Idle capacity is not saved up for later ticks.
    if (this.queue.length === 0) this.capacityCredit = 0;
    this.now = end;
    const tick = { at: start, arrived, served, rejected, queued: this.queue.length };
    this.ticks.push(tick);
    return tick;
  }

  advance(ms: number): void {
    const until = this.now + ms;
    while (this.now < until) this.step();
  }

  /** Runs until every host has its answer. */
  runToEnd(limitMs = 3_600_000): void {
    while (!this.finished() && this.now < limitMs) this.step();
  }

  finished(): boolean {
    return this.hosts.every((host) => host.state === "served" || host.state === "rejected");
  }

  totals(): Totals {
    const served = this.hosts.filter((host) => host.state === "served");
    return {
      sent: this.hosts.filter((host) => host.state !== "idle" && host.state !== "delayed").length,
      served: served.length,
      rejected: this.hosts.filter((host) => host.state === "rejected").length,
      peakPerSecond: peakPerSecond(this.hosts.map((host) => host.sendAt - ELAPSE_MS)),
      maxLatencyMs: Math.max(0, ...served.map((host) => host.latencyMs ?? 0)),
      doneAt: this.doneAt,
    };
  }
}

/** The scenario the catalog thumbnail replays: the same herd without and with a spread. */
export const THUMBNAIL_SCENARIO = {
  runs: [
    {
      hosts: 60,
      randomizedDelaySec: 0,
      fixedRandomDelay: false,
      capacityPerSecond: 10,
      queueLimit: 10,
    },
    {
      hosts: 60,
      randomizedDelaySec: 12,
      fixedRandomDelay: true,
      capacityPerSecond: 10,
      queueLimit: 10,
    },
  ],
  periodMs: 15_000,
  /** Shown when motion is reduced: both runs have finished. */
  stillAtMs: 14_000,
} as const satisfies { runs: readonly SimulationParams[]; periodMs: number; stillAtMs: number };
