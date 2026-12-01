import {
  BUCKET_MS,
  type Bucket,
  type MetastableFailureSimulation,
  type Trigger,
} from "@/entities/pattern/catalog/metastable-failure/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** Share of finished user requests that must succeed for the run to count as healthy. */
const HEALTHY_SHARE = 0.95;

/** A stretch in which the operator held the load down (the strong action). */
export interface Cut {
  readonly from: number;
  readonly until: number;
}

/**
 * The operator's load cut: holds the users' load at `loadPerSecond` until `until`, then puts
 * back the load the stage asks for. The model has no notion of a cut, so the stage keeps it.
 */
export class Operator {
  readonly cuts: Cut[] = [];
  /** The load to restore when the current cut ends. */
  private restoreTo = 0;

  get active(): Cut | undefined {
    return this.cuts.at(-1);
  }

  cutting(now: number): boolean {
    const cut = this.active;
    return cut !== undefined && now < cut.until;
  }

  startCut(sim: MetastableFailureSimulation, loadPerSecond: number, durationMs: number): void {
    if (!this.cutting(sim.now)) this.restoreTo = sim.params.loadPerSecond;
    this.cuts.push({ from: sim.now, until: sim.now + durationMs });
    sim.update({ loadPerSecond });
  }

  /** The load the operator wants after the cut; during a cut, a new slider value waits here. */
  setLoad(sim: MetastableFailureSimulation, loadPerSecond: number): void {
    if (this.cutting(sim.now)) this.restoreTo = loadPerSecond;
    else sim.update({ loadPerSecond });
  }

  /** Advances the model, ending a cut at its exact time. */
  advance(sim: MetastableFailureSimulation, ms: number): void {
    const end = sim.now + ms;
    const cut = this.active;
    if (cut && sim.now < cut.until && cut.until <= end) {
      sim.advance(cut.until - sim.now);
      sim.update({ loadPerSecond: this.restoreTo });
    }
    sim.advance(end - sim.now);
  }
}

export type StagePhase =
  | { readonly kind: "healthy" }
  | { readonly kind: "vulnerable" }
  | { readonly kind: "trigger"; readonly leftMs: number; readonly trigger: Trigger }
  | { readonly kind: "cut"; readonly leftMs: number }
  | { readonly kind: "stuck"; readonly sinceMs: number }
  | { readonly kind: "recovered" };

/**
 * Where the run is. After a trigger the run counts as stuck until 95% of the user requests that
 * finished in the last second succeed (also while none finish).
 */
export function stagePhase(sim: MetastableFailureSimulation, operator: Operator): StagePhase {
  const trigger = sim.triggers.at(-1);
  if (trigger && sim.now < trigger.until)
    return { kind: "trigger", leftMs: trigger.until - sim.now, trigger };
  const cut = operator.active;
  if (cut && sim.now < cut.until) return { kind: "cut", leftMs: cut.until - sim.now };
  if (!trigger)
    return sim.params.loadPerSecond < sim.hiddenCapacity()
      ? { kind: "healthy" }
      : { kind: "vulnerable" };
  const rate = sim.successRate(1000);
  return rate >= HEALTHY_SHARE
    ? { kind: "recovered" }
    : { kind: "stuck", sinceMs: sim.now - trigger.until };
}

export type Band = "trigger" | "sustain" | "cut";

/** What a bucket on the timeline shows: the trigger, the sustaining effect or the cut. */
export function bucketBand(
  sim: MetastableFailureSimulation,
  cuts: readonly Cut[],
  bucket: Bucket,
): Band | null {
  const end = bucket.start + BUCKET_MS;
  const overlaps = (from: number, until: number) => from < end && until > bucket.start;
  if (sim.triggers.some((trigger) => overlaps(trigger.from, trigger.until))) return "trigger";
  if (cuts.some((cut) => overlaps(cut.from, cut.until))) return "cut";
  const first = sim.triggers[0];
  if (!first || bucket.start < first.until) return null;
  const done = bucket.succeeded + bucket.failed;
  if (bucket.users === 0) return null;
  return done === 0 || bucket.succeeded / done < HEALTHY_SHARE ? "sustain" : null;
}

export const BAND_TONE: Record<Band, Tone> = { trigger: "fail", sustain: "block", cut: "probe" };

/** The last `count` finished buckets, oldest first. */
export function finishedBuckets(sim: MetastableFailureSimulation, count: number): Bucket[] {
  return sim.buckets.filter((bucket) => bucket.start + BUCKET_MS <= sim.now + 1e-9).slice(-count);
}

/** Converts a per-bucket count to a per-second rate. */
export const perSecond = (count: number) => count * (1000 / BUCKET_MS);

/** Retries per second over the last whole second. */
export function retryRate(sim: MetastableFailureSimulation): number {
  const end = Math.floor(sim.now / BUCKET_MS) * BUCKET_MS;
  return sim.totals(end - 1000, end).retries;
}

/**
 * Positions (0 to 1) of the dots moving along a lane: one per `perDot` per second, at most
 * `maxDots`, all at the same speed so a busier lane looks denser.
 */
export function laneDots(rate: number, now: number, perDot = 40, maxDots = 8, periodMs = 900) {
  const dots = rate <= 0 ? 0 : Math.min(maxDots, Math.ceil(rate / perDot));
  return Array.from({ length: dots }, (_, dot) => (now / periodMs + dot / dots) % 1);
}

/** Runs of equal bands on the timeline, as [first index, last index] per run. */
export function bandRuns(bands: readonly (Band | null)[]) {
  const runs: { band: Band; first: number; last: number }[] = [];
  bands.forEach((band, index) => {
    const last = runs.at(-1);
    if (band && last && last.band === band && last.last === index - 1) last.last = index;
    else if (band) runs.push({ band, first: index, last: index });
  });
  return runs;
}
