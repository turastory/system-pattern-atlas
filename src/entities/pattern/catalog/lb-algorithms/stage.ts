import {
  inFlightAt,
  percentile,
  type Run,
} from "@/entities/pattern/catalog/lb-algorithms/simulation";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** How long a finished run stays on screen before the loop starts over, in ms. */
export const HOLD_MS = 1600;
/** How long an arriving request is drawn on its way to the backend, in ms. */
export const TRIP_MS = 60;

/** What is on stage `ms` into a run. */
export function frameAt(run: Run, ms: number) {
  const count = run.params.backends.length;
  const inFlight = inFlightAt(run.jobs, count, ms);
  const { staleMs } = run.params;
  // What a balancer with stale counts sees: the counts at the last refresh.
  const seen = staleMs > 0 ? inFlightAt(run.jobs, count, Math.floor(ms / staleMs) * staleMs) : null;
  const trips = run.jobs.filter((job) => job.at <= ms && ms < job.at + TRIP_MS);
  const finished = run.jobs.filter((job) => job.finish <= ms);
  return { inFlight, seen, trips, finished };
}

export interface PeakPoint {
  readonly at: number;
  /** The highest in-flight count per backend up to `at`, sampled at arrivals. */
  readonly peaks: readonly number[];
}

/** Running peaks of in-flight counts, one point per arrival. Compute once per run. */
export function peakTimeline(run: Run): PeakPoint[] {
  const count = run.params.backends.length;
  let peaks = Array.from({ length: count }, () => 0);
  return run.jobs.map((job) => {
    const now = inFlightAt(run.jobs, count, job.at);
    peaks = peaks.map((value, index) => Math.max(value, now[index] ?? 0));
    return { at: job.at, peaks };
  });
}

/** The peaks reached by `ms`. */
export function peaksBy(
  timeline: readonly PeakPoint[],
  ms: number,
  count: number,
): readonly number[] {
  let found: PeakPoint | undefined;
  for (const point of timeline) {
    if (point.at > ms) break;
    found = point;
  }
  return found?.peaks ?? Array.from({ length: count }, () => 0);
}

/** p99 of the requests finished by `ms`. */
export const p99By = (run: Run, ms: number): number =>
  percentile(
    run.jobs.filter((job) => job.finish <= ms),
    0.99,
  );
