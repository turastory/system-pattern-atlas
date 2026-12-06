/**
 * Metric types as recorded runs (research/verify/metric-types, copied to recordedRuns.ts).
 * Local runs on one machine: every container shares a colima VM (4 vCPUs) on a 14-core host.
 * Prometheus 3.8.0 scrapes Go apps instrumented with client_golang v1.25.0 every 5 s.
 * - mt/counter: 60 s of load (20 requests a second, 300 more every 7 s) on an app that exposes a
 *   counter and a gauge of the previous second's requests; the app restarts at 30 s.
 * - mt/dist: three instances observe 18,000, 10,000 and 2,000 latencies (lognormal, medians 40,
 *   60 and 400 ms) into a summary and into classic (default and 10 ms buckets) and native
 *   histograms.
 * - mt/spike: 10,000 latencies around 300 ms through the same metrics.
 *
 * Thumbnail scenario (stage.ts THUMB, the mt/dist run):
 * - The latencies of three instances stack up into one histogram, bar by bar.
 * - A line marks the 99th percentile computed from the merged histogram.
 * - A dashed red line marks the average of the three instances' summary p99s, well to the left.
 */
import { RECORDED } from "@/entities/pattern/catalog/metric-types/recordedRuns";

export type SceneId = "gauge" | "counter" | "summary" | "histogram" | "buckets" | "native";

/** The value of `metric` recorded by `node` in `run`. */
export function recorded(run: string, node: string, metric: string): string {
  const found = RECORDED.rows.find(
    (row) => row.run === run && row.node === node && row.metric === metric,
  );
  if (!found) throw new Error(`no recorded row ${run} ${node} ${metric}`);
  return found.value;
}
const num = (run: string, node: string, metric: string) => Number(recorded(run, node, metric));
const list = (run: string, node: string, metric: string) =>
  recorded(run, node, metric).split(",").map(Number);

/** A sample at `ms` from the load start. */
export interface Sample {
  readonly ms: number;
  readonly value: number;
}
const samples = (metric: string): Sample[] =>
  recorded("mt/counter", "prometheus", metric)
    .split(",")
    .map((pair) => {
      const [ms, value] = pair.split(":");
      return { ms: Number(ms), value: Number(value) };
    });

/** One cumulative bucket. */
export interface Bucket {
  readonly le: number;
  readonly count: number;
}
const buckets = (run: string, node: string, metric: string): Bucket[] =>
  recorded(run, node, metric)
    .split(",")
    .map((pair) => {
      const [le, count] = pair.split(":");
      return { le: le === "+Inf" ? Infinity : Number(le), count: Number(count) };
    });

/** Per-bucket counts (not cumulative) of the finite buckets: [lower, upper, count]. */
export function perBucket(cumulative: readonly Bucket[]): { lo: number; hi: number; n: number }[] {
  const out: { lo: number; hi: number; n: number }[] = [];
  let lo = 0;
  let below = 0;
  for (const { le, count } of cumulative) {
    if (le === Infinity) break;
    out.push({ lo, hi: le, n: count - below });
    lo = le;
    below = count;
  }
  return out;
}

export const LOAD_S = 60;
export const SCRAPE_S = num("mt/counter", "prometheus", "scrape_interval_s");

export const COUNTER = {
  okPerSecond: list("mt/counter", "load", "ok_per_second"),
  ok: num("mt/counter", "load", "ok"),
  failed: num("mt/counter", "load", "failed"),
  restartMs: num("mt/counter", "app", "restart_ms"),
  finals: list("mt/counter", "app", "final_requests"),
  counter: samples("counter_samples"),
  gauge: samples("gauge_samples"),
  increase: num("mt/counter", "prometheus", "increase"),
  resets: num("mt/counter", "prometheus", "resets"),
  adjusted: num("mt/counter", "derived", "adjusted_delta"),
  naive: num("mt/counter", "derived", "naive_delta"),
  lastBeforeReset: num("mt/counter", "derived", "last_before_reset"),
  lost: num("mt/counter", "derived", "lost_after_last_scrape"),
  gaugeEstimate: num("mt/counter", "derived", "gauge_estimate"),
  bursts: list("mt/counter", "load", "burst_seconds"),
  burstsSeen: list("mt/counter", "derived", "bursts_seen_by_gauge"),
};

export const INSTANCES = ["a", "b", "c"] as const;
export type Instance = (typeof INSTANCES)[number];
export const QUANTILES = ["p50", "p90", "p99"] as const;
type Tag = (typeof QUANTILES)[number];

const perTag = (node: string, metric: (tag: Tag) => string) =>
  Object.fromEntries(QUANTILES.map((tag) => [tag, num("mt/dist", node, metric(tag))])) as Record<
    Tag,
    number
  >;

export const DIST = {
  observations: Object.fromEntries(
    INSTANCES.map((i) => [i, num("mt/dist", `mt-${i}`, "observations")]),
  ) as Record<Instance, number>,
  total: num("mt/dist", "all", "observations"),
  instanceTrue: Object.fromEntries(
    INSTANCES.map((i) => [i, perTag(`mt-${i}`, (tag) => `true_${tag}`)]),
  ) as Record<Instance, Record<Tag, number>>,
  instanceSummary: Object.fromEntries(
    INSTANCES.map((i) => [i, perTag(`mt-${i}`, (tag) => `summary_${tag}`)]),
  ) as Record<Instance, Record<Tag, number>>,
  fineBuckets: Object.fromEntries(
    INSTANCES.map((i) => [i, buckets("mt/dist", `mt-${i}`, "fine_buckets")]),
  ) as Record<Instance, Bucket[]>,
  allTrue: perTag("all", (tag) => `true_${tag}`),
  summaryAvg: perTag("all", (tag) => `summary_avg_${tag}`),
  summaryMax: perTag("all", (tag) => `summary_max_${tag}`),
  coarse: perTag("all", (tag) => `coarse_${tag}`),
  fine: perTag("all", (tag) => `fine_${tag}`),
  native: perTag("all", (tag) => `native_${tag}`),
  coarseBuckets: buckets("mt/dist", "all", "coarse_buckets"),
};

const spikeTag = (metric: string) => ({
  p50: num("mt/spike", "mt-spike", `${metric}_p50`),
  p99: num("mt/spike", "mt-spike", `${metric}_p99`),
});
export const SPIKE = {
  observations: num("mt/spike", "mt-spike", "observations"),
  min: num("mt/spike", "mt-spike", "min"),
  max: num("mt/spike", "mt-spike", "max"),
  true: spikeTag("true"),
  summary: spikeTag("summary"),
  coarse: spikeTag("coarse"),
  fine: spikeTag("fine"),
  native: spikeTag("native"),
  coarseBuckets: buckets("mt/spike", "mt-spike", "coarse_buckets"),
  fineBuckets: buckets("mt/spike", "mt-spike", "fine_buckets"),
};

/** Series one instance's metric became in Prometheus. */
export const SERIES = {
  summary: num("mt/dist", "mt-a", "series_summary"),
  coarse: num("mt/dist", "mt-a", "series_coarse"),
  fine: num("mt/dist", "mt-a", "series_fine"),
  native: num("mt/dist", "mt-a", "series_native"),
};

export const ENV = {
  cores: num("mt/env", "host", "cores"),
  vmCpus: Number(recorded("mt/env", "host", "docker_vm").split(" ")[0]),
  prometheus: recorded("mt/env", "prometheus", "prometheus_build_info"),
  clientGolang: recorded("mt/env", "app", "client_golang"),
  promtoolTest: recorded("mt/promtool", "promtool", "promtool_test"),
};

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_600,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, both lines drawn. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
