import { createRng } from "@/shared/sim/rng";
import { HedgeBudget, type HedgeBudgetConfig } from "@/snippets/hedged-requests/hedge";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: a client sends a read every 150 ms to three replicas in turn; each answers in about
 *   110 to 160 ms. hedgingDelay is 200 ms, maxAttempts 2.
 * - Event: replica B stops making progress from 0.9 s to 1.9 s (a pause, such as garbage
 *   collection or a background job on the machine).
 * - Notice: reads sent to B wait, a second copy goes to the next replica after 200 ms and its
 *   answer wins, the copy stuck on B is cancelled, and the latency bar stays low.
 */

/**
 * Hedged requests simulation: one client, three replicas. Every read goes to the next replica in
 * turn; with hedging on, a read with no answer after `hedgingDelayMs` sends a copy to a replica
 * it hasn't tried, under the budget from the TypeScript example (`HedgeBudget`).
 * Model rules (one tick is 10 ms):
 * - Each hop between client and replica takes `hopMs`. A replica runs at most `slots` copies at
 *   once; others wait in its FIFO queue. A copy needs a random amount of work between
 *   `serviceMinMs` and `serviceMaxMs` (seeded).
 * - A paused replica does no work. During a slowdown every replica works `factor` times slower.
 * - The first answer to reach the client finishes the read; the other copies are cancelled
 *   (removed from the queue or stopped), as gRPC does.
 * Numbers this model produces are about the model, not about any real system.
 */

export const TICK_MS = 10;
export const REPLICAS = ["A", "B", "C"] as const;
export type ReplicaId = (typeof REPLICAS)[number];

export interface Pause {
  readonly replica: ReplicaId;
  readonly fromMs: number;
  readonly toMs: number;
}

export interface Slowdown {
  readonly fromMs: number;
  readonly toMs: number;
  /** Work takes this many times longer on every replica. */
  readonly factor: number;
}

export interface SimulationParams {
  /** hedgingPolicy `hedgingDelay` in ms; null turns hedging off, 0 sends every copy at once. */
  readonly hedgingDelayMs: number | null;
  /** hedgingPolicy `maxAttempts`: copies per read, the first included. */
  readonly maxAttempts: number;
  /** Caps extra copies at a share of reads (Finagle's maxExtraLoad); null for no cap. */
  readonly budget: HedgeBudgetConfig | null;
  readonly intervalMs: number;
  readonly hopMs: number;
  readonly serviceMinMs: number;
  readonly serviceMaxMs: number;
  readonly slots: number;
  readonly pauses: readonly Pause[];
  readonly slowdowns: readonly Slowdown[];
}

export type CopyState = "out" | "queued" | "running" | "back" | "won" | "cancelled";

export interface Copy {
  readonly id: number;
  readonly read: number;
  /** 1 for the first send, 2 and up for hedges. */
  readonly attempt: number;
  readonly replica: ReplicaId;
  readonly sentAt: number;
  state: CopyState;
  work: number;
  /** When the copy reached its replica, started work, finished work, or was cancelled. */
  arrivedAt: number | null;
  doneAt: number | null;
  endedAt: number | null;
}

export interface Read {
  readonly id: number;
  readonly startAt: number;
  copies: number;
  /** Hedges the budget refused for this read. */
  refused: number;
  doneAt: number | null;
  /** The attempt number whose answer won. */
  wonBy: number | null;
}

export class HedgedRequestsSimulation {
  now = 0;
  readonly reads: Read[] = [];
  readonly copies: Copy[] = [];
  readonly budget: HedgeBudget | null;
  private readonly random: () => number;
  private nextCopyId = 1;

  constructor(
    readonly params: SimulationParams,
    seed = 1,
  ) {
    this.random = createRng(seed);
    this.budget = params.budget ? new HedgeBudget(params.budget) : null;
  }

  /** Runs every tick whose start is before now + ms. */
  advance(ms: number): void {
    const end = this.now + ms;
    while (this.now < end - 1e-9) {
      this.tick();
      this.now += TICK_MS;
    }
  }

  isPaused(replica: ReplicaId, at = this.now): boolean {
    return this.params.pauses.some(
      (pause) => pause.replica === replica && at >= pause.fromMs && at < pause.toMs,
    );
  }

  /** Work done per ms on every replica now: 1, or less during a slowdown. */
  speed(at = this.now): number {
    const slowdown = this.params.slowdowns.find((item) => at >= item.fromMs && at < item.toMs);
    return slowdown ? 1 / slowdown.factor : 1;
  }

  /** Copies on a replica now, queued or running. */
  load(replica: ReplicaId): { readonly queued: number; readonly running: number } {
    const here = this.copies.filter((copy) => copy.replica === replica);
    return {
      queued: here.filter((copy) => copy.state === "queued").length,
      running: here.filter((copy) => copy.state === "running").length,
    };
  }

  /** Finished reads in order, with their latency. */
  finished(): { readonly read: Read; readonly latencyMs: number }[] {
    return this.reads
      .filter((read) => read.doneAt !== null)
      .map((read) => ({ read, latencyMs: (read.doneAt ?? 0) - read.startAt }));
  }

  /** Copies sent beyond the first, as a share of reads started. */
  extraLoad(): number {
    if (this.reads.length === 0) return 0;
    return (this.copies.length - this.reads.length) / this.reads.length;
  }

  /** The slowest finished read so far, in ms. */
  maxLatency(): number {
    return Math.max(0, ...this.finished().map((item) => item.latencyMs));
  }

  private tick(): void {
    const { params } = this;
    if (this.now >= this.reads.length * params.intervalMs) this.startRead();
    this.hedge();
    for (const copy of this.copies) {
      if (copy.state === "out" && this.now >= copy.sentAt + params.hopMs) {
        copy.state = "queued";
        copy.arrivedAt = this.now;
      }
    }
    for (const replica of REPLICAS) this.work(replica);
    for (const copy of this.copies) {
      if (copy.state !== "back" || copy.doneAt === null) continue;
      if (this.now < copy.doneAt + params.hopMs) continue;
      copy.endedAt = this.now;
      const read = this.reads[copy.read];
      if (!read || read.doneAt !== null) {
        copy.state = "cancelled";
        continue;
      }
      copy.state = "won";
      read.doneAt = this.now;
      read.wonBy = copy.attempt;
      this.cancelOthers(copy);
    }
  }

  private startRead(): void {
    const read: Read = {
      id: this.reads.length,
      startAt: this.now,
      copies: 0,
      refused: 0,
      doneAt: null,
      wonBy: null,
    };
    this.reads.push(read);
    this.budget?.onRequest();
    this.send(read);
    if (this.params.hedgingDelayMs === 0) {
      while (read.copies < this.params.maxAttempts && this.allowHedge(read)) this.send(read);
    }
  }

  private hedge(): void {
    const delay = this.params.hedgingDelayMs;
    if (delay === null || delay === 0) return;
    for (const read of this.reads) {
      if (read.doneAt !== null || read.copies >= this.params.maxAttempts) continue;
      if (read.refused > 0) continue;
      if (this.now - read.startAt < delay * read.copies) continue;
      if (this.allowHedge(read)) this.send(read);
    }
  }

  private allowHedge(read: Read): boolean {
    if (!this.budget || this.budget.tryHedge()) return true;
    read.refused += 1;
    return false;
  }

  private send(read: Read): void {
    const replica = REPLICAS[(read.id + read.copies) % REPLICAS.length] ?? "A";
    read.copies += 1;
    const { serviceMinMs, serviceMaxMs } = this.params;
    this.copies.push({
      id: this.nextCopyId,
      read: read.id,
      attempt: read.copies,
      replica,
      sentAt: this.now,
      state: "out",
      work: serviceMinMs + this.random() * (serviceMaxMs - serviceMinMs),
      arrivedAt: null,
      doneAt: null,
      endedAt: null,
    });
    this.nextCopyId += 1;
  }

  private work(replica: ReplicaId): void {
    const here = this.copies.filter(
      (copy) => copy.replica === replica && (copy.state === "queued" || copy.state === "running"),
    );
    let running = here.filter((copy) => copy.state === "running").length;
    for (const copy of here) {
      if (running >= this.params.slots) break;
      if (copy.state !== "queued") continue;
      copy.state = "running";
      running += 1;
    }
    if (this.isPaused(replica)) return;
    const done = TICK_MS * this.speed();
    for (const copy of here) {
      if (copy.state !== "running") continue;
      copy.work -= done;
      if (copy.work <= 1e-9) {
        copy.state = "back";
        copy.doneAt = this.now + TICK_MS;
      }
    }
  }

  private cancelOthers(winner: Copy): void {
    for (const copy of this.copies) {
      if (copy.read !== winner.read || copy === winner) continue;
      if (copy.state === "won" || copy.state === "cancelled") continue;
      copy.state = "cancelled";
      copy.endedAt = this.now;
    }
  }
}

/** The thumbnail's setting: three replicas, a read every 150 ms, B paused for a second. */
export const BASE_PARAMS: SimulationParams = {
  hedgingDelayMs: 200,
  maxAttempts: 2,
  budget: null,
  intervalMs: 150,
  hopMs: 25,
  serviceMinMs: 60,
  serviceMaxMs: 110,
  slots: 2,
  pauses: [{ replica: "B", fromMs: 900, toMs: 1900 }],
  slowdowns: [],
};

export const THUMBNAIL_SCENARIO = {
  params: BASE_PARAMS,
  /** Model time shown; the card plays it at half speed. */
  runMs: 2800,
  /** Shown when motion is reduced: B paused, a hedge on its way to C. */
  stillAtMs: 1280,
} as const satisfies { params: SimulationParams; runMs: number; stillAtMs: number };

/** Runs `params` from the start up to `ms`. */
export function replay(params: SimulationParams, ms: number, seed = 1): HedgedRequestsSimulation {
  const simulation = new HedgedRequestsSimulation(params, seed);
  simulation.advance(Math.floor(ms / TICK_MS) * TICK_MS);
  return simulation;
}
