/**
 * Metric cardinality as recorded runs (research/verify/cardinality, copied to recordedRuns.ts).
 * Local runs on one machine: every container shares a colima VM (4 vCPUs) on a 14-core host.
 * Each case starts a fresh Prometheus 3.8.0 (2 GiB, 2 CPUs, tmpfs storage) and a Go app
 * (client_golang v1.25.0), scrapes every 2 s for 30 s, then reads Prometheus' own metrics.
 * - ca/base: http_requests_total{route,status}, 3 routes x 2 statuses.
 * - ca/user-<n>: plus a user_id label with n values.
 * - ca/classic-<n>, ca/native-<n>: plus http_request_duration_seconds with the same labels, as a
 *   classic histogram (default buckets) or a native one.
 * - ca/raw-10000, ca/template-10000: 10,000 raw paths in route, or the same paths through
 *   snippets/cardinality Routes.Label.
 * - ca/limit-10000: ca/user-10000 with sample_limit 5000.
 *
 * Thumbnail scenario (stage.ts THUMB, the ca/user-* runs):
 * - Four bars for 10, 1,000, 10,000 and 100,000 user ids rise one after another.
 * - Bar height is the series Prometheus held, on a log scale; the last one turns red.
 * - The viewer should notice the series count follows the number of label values.
 */
import { RECORDED } from "@/entities/pattern/catalog/cardinality/recordedRuns";

export type SceneId = "series" | "explode" | "histogram" | "template" | "limit";

/** The value of `metric` in `run`. */
export function recorded(run: string, metric: string): string {
  const found = RECORDED.rows.find((row) => row.run === run && row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${metric}`);
  return found.value;
}
const num = (run: string, metric: string) => Number(recorded(run, metric));

export interface CardinalityRun {
  readonly run: string;
  readonly labelSets: number;
  readonly up: number;
  readonly headSeries: number;
  readonly requestsSeries: number;
  readonly durationSeries: number;
  readonly samplesScraped: number;
  readonly scrapeS: number;
  readonly promRssBytes: number;
  readonly promHeapBytes: number;
  readonly exceeded: number;
  readonly queryMs: number;
  /** histogram_quantile over the duration histogram, when the run had one. */
  readonly p99QueryMs: number | null;
  readonly expositionBytes: number;
}

export function cardinalityRun(run: string): CardinalityRun {
  const p99 = RECORDED.rows.find((row) => row.run === run && row.metric === "query_p99_ms");
  return {
    run,
    labelSets: num(run, "label_sets"),
    up: num(run, "up"),
    headSeries: num(run, "head_series"),
    requestsSeries: num(run, "requests_series"),
    durationSeries: num(run, "duration_series"),
    samplesScraped: num(run, "samples_scraped"),
    scrapeS: num(run, "scrape_duration_s"),
    promRssBytes: num(run, "prom_rss_bytes"),
    promHeapBytes: num(run, "prom_heap_alloc_bytes"),
    exceeded: num(run, "exceeded_sample_limit"),
    queryMs: num(run, "query_requests_ms"),
    p99QueryMs: p99 ? Number(p99.value) : null,
    expositionBytes: num(run, "exposition_bytes"),
  };
}

export const BASE = cardinalityRun("ca/base");
export const USER_COUNTS = [10, 1_000, 10_000, 100_000] as const;
export const USERS = USER_COUNTS.map((n) => ({ n, ...cardinalityRun(`ca/user-${n}`) }));
export const CLASSIC = ([10, 1_000, 10_000] as const).map((n) => ({
  n,
  ...cardinalityRun(`ca/classic-${n}`),
}));
export const NATIVE = ([1_000, 10_000] as const).map((n) => ({
  n,
  ...cardinalityRun(`ca/native-${n}`),
}));
export const RAW = cardinalityRun("ca/raw-10000");
export const TEMPLATE = cardinalityRun("ca/template-10000");
export const LIMIT = cardinalityRun("ca/limit-10000");
export const SAMPLE_LIMIT = num("ca/limit-10000", "sample_limit");

export const ENV = {
  cores: num("ca/env", "cores"),
  vmCpus: Number(recorded("ca/env", "docker_vm").split(" ")[0]),
  clientGolang: recorded("ca/env", "client_golang"),
  scrapeS: num("ca/env", "scrape_s"),
  promtool: recorded("ca/promtool", "promtool_check_config"),
  prometheus: RECORDED.images[0]!.version,
};

/** Base label values: 3 routes x 2 statuses. */
export const ROUTES = ["/health", "/users/{id}", "/orders/{id}"] as const;
export const STATUSES = ["200", "500"] as const;

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 4_600, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_600,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, all four bars up. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
