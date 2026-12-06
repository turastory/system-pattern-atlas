/**
 * The RED method as one recorded run (research/verify/red-method, copied to recordedRuns.ts).
 * A local run on one machine: every container shares a colima VM (4 vCPUs) on a 14-core host.
 * Prometheus 3.8.0 scrapes a Go service instrumented with client_golang v1.25.0 every 2 s; an
 * open-loop load generator sends items 40/s, search 30/s, cart 20/s, checkout 10/s for 120 s.
 * Incidents injected through /admin/fault:
 * - 30 to 60 s: /api/search answers 5% of requests with 500.
 * - 60 to 90 s: 3% of /api/cart requests take 400 ms longer.
 * - 90 to 120 s: the workers behind /api/checkout take 400 ms a job instead of 20 ms.
 * PromQL windows are [20s]; readings at 28, 58, 88 and 118 s fall inside one phase each.
 *
 * Thumbnail scenario (stage.ts THUMB):
 * - Three routes' p99 lines draw left to right, with the process CPU line flat below them.
 * - At 60 s the cart line jumps to about 350 ms and turns red; the others and the CPU stay flat.
 * - The end frame holds the jump.
 */
import { RECORDED } from "@/entities/pattern/catalog/red-method/recordedRuns";

export type SceneId = "cpu" | "rate" | "errors" | "duration" | "queue";

export const RUN = "rd/incidents";
export const ROUTES = ["/api/items", "/api/search", "/api/cart", "/api/checkout"] as const;
export type Route = (typeof ROUTES)[number];
export const PHASES = ["baseline", "search_errors", "cart_slow", "workers_slow"] as const;
export type Phase = (typeof PHASES)[number];
/** Phase starts in ms from the load start; each lasts 30 s. */
export const PHASE_START: Record<Phase, number> = {
  baseline: 0,
  search_errors: 30_000,
  cart_slow: 60_000,
  workers_slow: 90_000,
};
export const LOAD_MS = 120_000;

/** The value of `metric` recorded by `node` in `run`. */
export function recorded(run: string, node: string, metric: string): string {
  const found = RECORDED.rows.find(
    (row) => row.run === run && row.node === node && row.metric === metric,
  );
  if (!found) throw new Error(`no recorded row ${run} ${node} ${metric}`);
  return found.value;
}
const num = (node: string, metric: string) => Number(recorded(RUN, node, metric));

/** A Prometheus series sample at `ms` from the load start. */
export interface Sample {
  readonly ms: number;
  readonly value: number;
}
const series = (node: string, metric: string): Sample[] =>
  recorded(RUN, node, metric)
    .split(",")
    .map((pair) => {
      const [ms, value] = pair.split(":");
      return { ms: Number(ms), value: Number(value) };
    });

const perRoute = <T>(read: (route: Route) => T) =>
  Object.fromEntries(ROUTES.map((route) => [route, read(route)])) as Record<Route, T>;

/** Series every 2 s from 2 s to 120 s of the load, over [20s] windows. */
export const SERIES = {
  rate: perRoute((r) => series(`route ${r}`, "rate_series")),
  errorRatio: perRoute((r) => series(`route ${r}`, "error_ratio_series")),
  p99: perRoute((r) => series(`route ${r}`, "p99_series")),
  p50: perRoute((r) => series(`route ${r}`, "p50_series")),
  avg: perRoute((r) => series(`route ${r}`, "avg_series")),
  allErrorRatio: series("prometheus", "all_error_ratio_series"),
  allP99: series("prometheus", "all_p99_series"),
  cpu: series("prometheus", "cpu_series"),
  queue: series("prometheus", "queue_series"),
  jobsDone: series("prometheus", "jobs_done_series"),
};

export interface PhaseReading {
  readonly route: Record<
    Route,
    { rate: number; errorRatio: number; p50: number; p99: number; avg: number }
  >;
  readonly allErrorRatio: number;
  readonly allP50: number;
  readonly allP99: number;
  readonly cpu: number;
  readonly queue: number;
  readonly jobsDone: number;
}

/** Readings at the end of each phase (28, 58, 88 and 118 s). */
export const READING = Object.fromEntries(
  PHASES.map((phase) => [
    phase,
    {
      route: perRoute((r) => ({
        rate: num(`route ${r}`, `${phase}_rate`),
        errorRatio: num(`route ${r}`, `${phase}_error_ratio`),
        p50: num(`route ${r}`, `${phase}_p50`),
        p99: num(`route ${r}`, `${phase}_p99`),
        avg: num(`route ${r}`, `${phase}_avg`),
      })),
      allErrorRatio: num("all", `${phase}_error_ratio`),
      allP50: num("all", `${phase}_p50`),
      allP99: num("all", `${phase}_p99`),
      cpu: num("app", `${phase}_cpu`),
      queue: num("app", `${phase}_queue`),
      jobsDone: num("app", `${phase}_jobs_done_rate`),
    },
  ]),
) as Record<Phase, PhaseReading>;

/** What the load generator saw per route: sent, answered below 500, failed. */
export const CLIENT = perRoute((r) => {
  const [sent = 0, ok = 0, failed = 0] = recorded(RUN, "load", `client_${r}`)
    .split(",")
    .map(Number);
  return { sent, ok, failed };
});

/** Series the two RED metrics became in Prometheus. */
export const SERIES_COUNT = {
  durationBuckets: num("prometheus", "series_duration_buckets"),
  requestsTotal: num("prometheus", "series_requests_total"),
};

export const ENV = {
  cores: Number(recorded("rd/env", "host", "cores")),
  vmCpus: Number(recorded("rd/env", "host", "docker_vm").split(" ")[0]),
  kernel: recorded("rd/env", "host", "kernel"),
  prometheus: recorded("rd/env", "prometheus", "prometheus_build_info"),
  clientGolang: recorded("rd/env", "app", "client_golang"),
  promtoolTest: recorded("rd/promtool", "promtool", "promtool_test"),
};

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_600,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, the cart jump drawn. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
