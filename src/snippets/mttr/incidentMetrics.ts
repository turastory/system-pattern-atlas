/**
 * Incident time metrics from an incident log, and the resampling check that shows how much
 * they move by chance. The recorded mttr runs computed every number on the page with this file
 * from a generated log; incident_metrics.sql computes the same summaries in PostgreSQL.
 *
 * "MTTR" names several intervals. Each definition below says which two timestamps it spans,
 * so two teams can tell whether they measure the same thing.
 */
export interface Incident {
  readonly id: string;
  /** What started it; DORA's failed deployment recovery time counts only "deploy". */
  readonly cause: "deploy" | "other";
  /** Epoch milliseconds. */
  readonly start: number;
  readonly detected: number;
  readonly acknowledged: number;
  /** Users no longer see severe impact; the system may still be degraded. */
  readonly mitigated: number;
  /** Normal operation again. */
  readonly recovered: number;
  /** Follow-up fixes done so it does not happen again. */
  readonly resolved: number;
}

type Stamp = Exclude<keyof Incident, "id" | "cause">;

export const DEFINITIONS = {
  /** Time to detect: first impact to the operator knowing. */
  ttd: ["start", "detected"],
  /** Time to acknowledge: alert to someone working on it. */
  tta: ["detected", "acknowledged"],
  /** Time to mitigate: first impact to no severe impact. */
  ttm: ["start", "mitigated"],
  /** Time to recovery (or restore): first impact to normal operation. */
  recovery: ["start", "recovered"],
  /** Time to repair: work starting to normal operation. */
  repair: ["acknowledged", "recovered"],
  /** Time to respond: alert to normal operation. */
  respond: ["detected", "recovered"],
  /** Time to resolve: first impact to the follow-up fixes being done. */
  resolve: ["start", "resolved"],
} as const satisfies Record<string, readonly [Stamp, Stamp]>;

export type Definition = keyof typeof DEFINITIONS;

/** Minutes each incident spent in the interval `definition` names. */
export function durations(
  incidents: readonly Incident[],
  definition: Definition,
  only?: Incident["cause"],
): number[] {
  const [from, to] = DEFINITIONS[definition];
  return incidents
    .filter((incident) => only === undefined || incident.cause === only)
    .map((incident) => (incident[to] - incident[from]) / 60_000);
}

/** Linear interpolation between closest ranks, the same as PostgreSQL percentile_cont. */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = p * (sorted.length - 1);
  const low = Math.floor(rank);
  const high = Math.ceil(rank);
  return sorted[low]! + (sorted[high]! - sorted[low]!) * (rank - low);
}

export const mean = (values: readonly number[]) =>
  values.length === 0 ? NaN : values.reduce((sum, value) => sum + value, 0) / values.length;

export interface Summary {
  readonly n: number;
  readonly mean: number;
  readonly median: number;
  readonly p90: number;
  readonly max: number;
}

export function summarize(values: readonly number[]): Summary {
  return {
    n: values.length,
    mean: mean(values),
    median: percentile(values, 0.5),
    p90: percentile(values, 0.9),
    max: values.length === 0 ? NaN : Math.max(...values),
  };
}

/** Calendar quarter of the incident's start in UTC, e.g. "2025-Q3". */
export function quarterOf(incident: Pick<Incident, "start">): string {
  const date = new Date(incident.start);
  return `${date.getUTCFullYear()}-Q${Math.floor(date.getUTCMonth() / 3) + 1}`;
}

export function byQuarter(
  incidents: readonly Incident[],
  definition: Definition,
): { readonly quarter: string; readonly summary: Summary }[] {
  const quarters = [...new Set(incidents.map(quarterOf))].sort();
  return quarters.map((quarter) => ({
    quarter,
    summary: summarize(
      durations(
        incidents.filter((incident) => quarterOf(incident) === quarter),
        definition,
      ),
    ),
  }));
}

/**
 * Davidovič's check ("Incident Metrics in SRE", 2021): draw two groups of n/2 incidents from the
 * same durations, shorten the second group by `improvement` (0.1 is 10%), and see how the
 * difference of a statistic spreads over many trials. Returns the 5th and 95th percentile of
 * (first - second) and the share of trials where the improved group looked worse.
 */
export function resampleDifference(
  population: readonly number[],
  n: number,
  trials: number,
  random: () => number,
  {
    improvement = 0,
    statistic = mean,
  }: { improvement?: number; statistic?: (values: readonly number[]) => number } = {},
): { readonly low: number; readonly high: number; readonly shareWorse: number } {
  const half = Math.floor(n / 2);
  const draw = () =>
    Array.from({ length: half }, () => population[Math.floor(random() * population.length)]!);
  const diffs: number[] = [];
  let worse = 0;
  for (let trial = 0; trial < trials; trial += 1) {
    const before = statistic(draw());
    const after = statistic(draw().map((value) => value * (1 - improvement)));
    diffs.push(before - after);
    if (after > before) worse += 1;
  }
  return {
    low: percentile(diffs, 0.05),
    high: percentile(diffs, 0.95),
    shareWorse: worse / trials,
  };
}

/** A small seeded generator (mulberry32), so a resampling run can be repeated exactly. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}
