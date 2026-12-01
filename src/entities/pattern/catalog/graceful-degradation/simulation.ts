import { createRng } from "@/shared/sim/rng";
import {
  CONFIG_NAMES,
  isFresh,
  pageStatus,
  resolvePart,
  type CacheEntry,
  type CallOutcome,
  type PageStatus,
  type PartConfig,
  type PartSource,
} from "@/snippets/graceful-degradation/degradation";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): two runs of the same product page, side by side.
 * - Start: 10 pages/s, each built from product (essential), reviews and recommendations (optional).
 *   One run treats every part as essential with one 2 s timeout; the other degrades.
 * - Event: from 2 s to 5.5 s recommendations stops answering in time (3 s per call).
 * - Notice: without degradation every page waits 2 s and fails. With degradation the page still
 *   answers in about 300 ms (proxy_read_timeout) with static recommendations; product stays fresh.
 */

/**
 * Graceful degradation simulation: a page service builds each page from three dependencies,
 * calling them at once. Every call is resolved with resolvePart and pageStatus from the
 * TypeScript example, so the stage follows the same rules as that code.
 *
 * Model rules (one tick is 10 ms):
 * - Pages arrive at a steady `pagesPerSecond`. A healthy dependency answers in about
 *   `latencyMs` (75% to 125%). A slow one takes `slowLatencyMs`; a failing one answers with an
 *   error after its normal latency.
 * - A part whose cached copy is still fresh (cacheValidMs) is served from the cache in one tick
 *   without a call.
 * - A call ends at its answer or at the part's timeoutMs, whichever is first.
 * - A page ends when every part is resolved, or as soon as an essential part fails; its other
 *   calls are then cancelled (as Promise.all with an AbortController does).
 * - degradation "off" runs the same page with every part essential, one `offTimeoutMs` for all
 *   and no cache: the page needs every dependency.
 */

export { CONFIG_NAMES };

export const TICK_MS = 10;
export const PARTS = ["product", "reviews", "recommendations"] as const;
export type Part = (typeof PARTS)[number];

export type Degradation = "off" | "on";

export interface SimulationParams {
  readonly degradation: Degradation;
  readonly pagesPerSecond: number;
  /** Part settings when degradation is "on" (the nginx.conf values). */
  readonly parts: { readonly [P in Part]: PartConfig<string> };
  /** The one timeout every part gets when degradation is "off". */
  readonly offTimeoutMs: number;
  /** Median answer time of each healthy dependency. */
  readonly latencyMs: { readonly [P in Part]: number };
  /** Optional parts whose kill switch is on: no call, fallback at once. */
  readonly killSwitch: readonly Part[];
}

/** What is wrong with each dependency right now. */
export type Fault = { readonly [P in Part]?: "slow" | "error" };
export const HEALTHY: Fault = {};
export const SLOW_LATENCY_MS = 3000;

export type PartPhase = "calling" | "done" | "cancelled";

export interface PartState {
  readonly part: Part;
  phase: PartPhase;
  /** When the call answers or times out. */
  endsAt: number;
  /** How the call ends; set when it starts. */
  outcome: CallOutcome<string>["kind"];
  source: PartSource | null;
}

export interface PageRequest {
  readonly id: number;
  readonly startedAt: number;
  readonly parts: { [P in Part]: PartState };
}

export interface FinishedPage {
  readonly id: number;
  readonly startedAt: number;
  readonly endedAt: number;
  readonly status: PageStatus;
  readonly sources: { readonly [P in Part]: PartSource | null };
}

export type PageCounters = Record<PageStatus, number>;

/** Finished pages kept for drawing. */
const RECENT_MS = 3000;

export class GracefulDegradationSimulation {
  now = 0;
  readonly inFlight: PageRequest[] = [];
  readonly recent: FinishedPage[] = [];
  readonly pages: PageCounters = { full: 0, degraded: 0, failed: 0 };
  /** How each part was served, over the whole run. */
  readonly sources: { [P in Part]: Record<PartSource, number> };
  /** Calls each dependency received (the load a degraded mode saves). */
  readonly calls: { [P in Part]: number } = { product: 0, reviews: 0, recommendations: 0 };
  /** Page latency, total over finished pages, for the mean. */
  private latencyTotal = 0;
  private readonly cache: { [P in Part]?: CacheEntry<string> } = {};
  private nextArrival = 0;
  private nextId = 1;
  private readonly random: () => number;

  constructor(
    readonly params: SimulationParams,
    seed = 1,
  ) {
    this.random = createRng(seed);
    const zero = (): Record<PartSource, number> => ({
      fresh: 0,
      cached: 0,
      stale: 0,
      static: 0,
      omitted: 0,
      failed: 0,
    });
    this.sources = { product: zero(), reviews: zero(), recommendations: zero() };
  }

  /** The settings a part runs with in this run. */
  configFor(part: Part): PartConfig<string> {
    const config = this.params.parts[part];
    if (this.params.degradation === "on") return config;
    return {
      name: config.name,
      criticality: "essential",
      timeoutMs: this.params.offTimeoutMs,
      cacheValidMs: 0,
      useStale: false,
    };
  }

  /** Calls each dependency has open right now. */
  get openCalls(): { [P in Part]: number } {
    const open = { product: 0, reviews: 0, recommendations: 0 };
    for (const page of this.inFlight) {
      for (const part of PARTS) if (page.parts[part].phase === "calling") open[part] += 1;
    }
    return open;
  }

  get finishedPages(): number {
    return this.pages.full + this.pages.degraded + this.pages.failed;
  }

  /** Mean time from arrival to answer (or failure) over finished pages, in ms. */
  get meanLatencyMs(): number {
    return this.finishedPages === 0 ? 0 : Math.round(this.latencyTotal / this.finishedPages);
  }

  /** Moves the clock forward by whole ticks. */
  advance(ms: number, fault: Fault = HEALTHY): void {
    const end = this.now + ms;
    while (this.now + TICK_MS <= end) this.tick(fault);
    while ((this.recent[0]?.endedAt ?? Infinity) < this.now - RECENT_MS) this.recent.shift();
  }

  private tick(fault: Fault): void {
    this.now += TICK_MS;
    for (const page of [...this.inFlight]) this.step(page);
    const interval = 1000 / this.params.pagesPerSecond;
    while (this.nextArrival <= this.now) {
      this.arrive(fault);
      this.nextArrival += interval;
    }
  }

  private arrive(fault: Fault): void {
    const parts = {} as PageRequest["parts"];
    for (const part of PARTS) parts[part] = this.startPart(part, fault);
    this.inFlight.push({ id: this.nextId++, startedAt: this.now, parts });
  }

  private startPart(part: Part, fault: Fault): PartState {
    const config = this.configFor(part);
    if (isFresh(config, this.cache[part], this.now)) {
      return {
        part,
        phase: "calling",
        endsAt: this.now + TICK_MS,
        outcome: "ok",
        source: "cached",
      };
    }
    if (this.params.degradation === "on" && this.params.killSwitch.includes(part)) {
      return { part, phase: "calling", endsAt: this.now, outcome: "skipped", source: null };
    }
    this.calls[part] += 1;
    const base = fault[part] === "slow" ? SLOW_LATENCY_MS : this.params.latencyMs[part];
    const answerMs = Math.max(TICK_MS, Math.round(base * (0.75 + 0.5 * this.random())));
    const timedOut = answerMs >= config.timeoutMs;
    const waitMs = Math.min(answerMs, config.timeoutMs);
    return {
      part,
      phase: "calling",
      endsAt: this.now + Math.ceil(waitMs / TICK_MS) * TICK_MS,
      outcome: timedOut ? "timeout" : fault[part] === "error" ? "error" : "ok",
      source: null,
    };
  }

  /** Resolves the parts whose calls ended, then finishes the page if it can. */
  private step(page: PageRequest): void {
    for (const part of PARTS) {
      const state = page.parts[part];
      if (state.phase !== "calling" || state.endsAt > this.now) continue;
      state.phase = "done";
      if (state.source === "cached") continue;
      const config = this.configFor(part);
      const outcome: CallOutcome<string> =
        state.outcome === "ok" ? { kind: "ok", value: part } : { kind: state.outcome };
      if (outcome.kind === "ok" && config.cacheValidMs > 0) {
        this.cache[part] = { value: part, storedAt: this.now };
      }
      state.source = resolvePart(config, outcome, this.cache[part]).source;
    }
    const states = PARTS.map((part) => page.parts[part]);
    const failed = states.some((s) => s.source === "failed");
    if (!failed && states.some((s) => s.phase === "calling")) return;
    for (const s of states) if (s.phase === "calling") s.phase = "cancelled";
    this.finish(page);
  }

  private finish(page: PageRequest): void {
    this.inFlight.splice(this.inFlight.indexOf(page), 1);
    const resolved = PARTS.map((part) => page.parts[part].source).filter(
      (s): s is PartSource => s !== null,
    );
    const status = pageStatus(resolved);
    this.pages[status] += 1;
    for (const part of PARTS) {
      const source = page.parts[part].source;
      if (source) this.sources[part][source] += 1;
    }
    this.latencyTotal += this.now - page.startedAt;
    this.recent.push({
      id: page.id,
      startedAt: page.startedAt,
      endedAt: this.now,
      status,
      sources: {
        product: page.parts.product.source,
        reviews: page.parts.reviews.source,
        recommendations: page.parts.recommendations.source,
      },
    });
  }
}

/** The thumbnail: no degradation vs degradation, recommendations slow from 2 s to 5.5 s. */
export const THUMBNAIL_SCENARIO = {
  base: {
    degradation: "off",
    pagesPerSecond: 10,
    parts: {
      product: {
        name: "product",
        criticality: "essential",
        timeoutMs: 2000,
        cacheValidMs: 0,
        useStale: false,
      },
      reviews: {
        name: "reviews",
        criticality: "optional",
        timeoutMs: 300,
        cacheValidMs: 1000,
        useStale: true,
      },
      recommendations: {
        name: "recommendations",
        criticality: "optional",
        timeoutMs: 300,
        cacheValidMs: 0,
        useStale: false,
        staticFallback: "bestsellers",
      },
    },
    offTimeoutMs: 2000,
    latencyMs: { product: 80, reviews: 60, recommendations: 120 },
    killSwitch: [],
  },
  periodMs: 8_000,
  /** Shown when motion is reduced: mid-slowdown. */
  stillAtMs: 4_500,
  faultAt: (ms: number): Fault => (ms >= 2000 && ms < 5500 ? { recommendations: "slow" } : HEALTHY),
} as const satisfies {
  base: SimulationParams;
  periodMs: number;
  stillAtMs: number;
  faultAt: (ms: number) => Fault;
};

/** Replays one run of the thumbnail scenario up to `ms`, in 50 ms steps. */
export function replayThumbnail(
  degradation: Degradation,
  ms: number,
): GracefulDegradationSimulation {
  const simulation = new GracefulDegradationSimulation({
    ...THUMBNAIL_SCENARIO.base,
    degradation,
  });
  const step = 50;
  while (simulation.now + step <= ms) {
    simulation.advance(step, THUMBNAIL_SCENARIO.faultAt(simulation.now));
  }
  return simulation;
}
