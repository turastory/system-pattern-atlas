/**
 * SLIs and SLOs from one recorded run (research/verify/sli-slo, copied to recordedRuns.ts) and one
 * model of 60 days (sli.ts).
 *
 * The run is local, on one machine: every container shares a colima VM (4 vCPUs) on a 14-core
 * host. A Go service (client_golang v1.25.0) sits behind nginx; Prometheus 3.8.0 scrapes it every
 * second; an open-loop load generator sends 100 requests a second through nginx for 300 s. Three
 * faults come one at a time:
 * - slow, 60 s to 120 s: every 33rd request takes 150 ms more;
 * - errors, 150 s to 210 s: every 100th request fails at once with 500;
 * - down, 240 s: the service closes its listener for 5 s, and nginx answers 502.
 * The same requests are counted by the load generator (client), nginx's access log (load
 * balancer) and the service's own counters (app).
 *
 * The 60-day model: 100,000 requests a day, 20 of them bad, 2,000 more bad on day 27 and 600 more
 * on day 41 (1-based). A 99.9% SLO judged over a 28-day rolling window and over 30-day calendar
 * periods.
 *
 * Thumbnail scenario (stage.ts THUMB):
 * - The availability SLI so far, as nginx and as the service counted it, draws over the 300 s run.
 * - Both stay over the dashed 99% target through the error fault.
 * - At 240 s the line counted at nginx drops under the target and turns red; the service's does not.
 */
import { RECORDED } from "@/entities/pattern/catalog/sli-slo/recordedRuns";
import { calendarToDate, type Counts, ratio, rolling } from "@/snippets/sli-slo/sli";

export type SceneId = "availability" | "latency" | "objective" | "vantage" | "window";

/** The value of `metric` recorded by `node` in `run`. */
export function recorded(run: string, node: string, metric: string): string {
  const found = RECORDED.rows.find(
    (row) => row.run === run && row.node === node && row.metric === metric,
  );
  if (!found) throw new Error(`no recorded row ${run} ${node} ${metric}`);
  return found.value;
}
const RUN = "slo/measure";
const list = (node: string, metric: string) => recorded(RUN, node, metric).split(",").map(Number);
const pairs = (metric: string) =>
  recorded(RUN, "prometheus", metric)
    .split(",")
    .map((pair) => {
      const [s, v] = pair.split(":");
      return { s: Number(s), v: Number(v) };
    });
/** "29441/29501=0.997966" as counts. */
const counts = (metric: string): Counts => {
  const [good, valid] = recorded(RUN, "derived", metric).split("=")[0]!.split("/").map(Number);
  return { good: good!, valid: valid! };
};

export const END_S = 300;
/** Seconds from the load start: [start, end] of each fault. */
export const FAULT = {
  slow: [60, 120],
  errors: [150, 210],
  down: [240, 245],
} as const;

export const PLACES = ["client", "nginx", "app"] as const;
export type Place = (typeof PLACES)[number];

/** Good among valid requests over the whole run, at each place. */
export const AVAILABILITY: Record<Place, Counts> = {
  client: counts("client_availability"),
  nginx: counts("nginx_availability"),
  app: counts("app_availability"),
};
/** Requests that took at most 100 ms among the requests that did not fail, at each place. */
export const LATENCY: Record<Place, Counts> = {
  client: counts("client_latency_sli"),
  nginx: counts("nginx_latency_sli"),
  app: counts("app_latency_sli"),
};

const appValid = pairs("app_valid_cumulative");
const appBad = pairs("app_bad_cumulative");
/** Bad requests in each second, at each place (the app's from its counters' increments). */
export const BAD_PER_SECOND: Record<Place, readonly number[]> = {
  client: list("client", "bad_per_second"),
  nginx: list("nginx", "bad_per_second").slice(0, END_S),
  app: Array.from({ length: END_S }, (_, s) => {
    const at = (k: number) => appBad.find((p) => p.s === k)?.v ?? 0;
    return at(s + 1) - at(s);
  }),
};

/** The availability SLI so far, every second from 1 s, as each place counted it. */
export const SO_FAR: Record<"nginx" | "app", readonly { s: number; v: number }[]> = {
  nginx: (() => {
    const ok = list("nginx", "ok_per_second");
    const bad = list("nginx", "bad_per_second");
    let good = 0;
    let valid = 0;
    return ok.slice(0, END_S).map((o, s) => {
      good += o;
      valid += o + bad[s]!;
      return { s: s + 1, v: ratio({ good, valid }) };
    });
  })(),
  app: appValid
    .filter((p) => p.s <= END_S)
    .map((p) => {
      const bad = appBad.find((b) => b.s === p.s)?.v ?? 0;
      return { s: p.s, v: ratio({ good: p.v - bad, valid: p.v }) };
    }),
};

/** The p99 and the latency SLI of each 10 s window, at the window's end. */
export const WINDOWS = pairs("p99_10s").map((p, i) => ({
  s: p.s,
  p99: p.v,
  sli: pairs("latency_sli_10s")[i]!.v,
}));
export const P99 = {
  /** The p99 of every request of the run. */
  run: Number(recorded(RUN, "prometheus", "p99_run")),
  meanOfWindows: Number(recorded(RUN, "derived", "p99_10s_mean")),
  maxOfWindows: Number(recorded(RUN, "derived", "p99_10s_max")),
  windowsOver: Number(recorded(RUN, "derived", "p99_10s_over_100ms")),
};
export const LATENCY_THRESHOLD = 0.1;
export const OBJECTIVES = [0.99, 0.999] as const;

export const ENV = {
  cores: Number(recorded("slo/env", "host", "cores")),
  vmCpus: Number(recorded("slo/env", "host", "docker_vm").split(" ")[0]),
  prometheus: recorded("slo/env", "prometheus", "prometheus_build_info"),
  clientGolang: recorded("slo/env", "app", "client_golang"),
  nginx: recorded("slo/env", "nginx", "nginx_version"),
  promtoolTest: recorded("slo/promtool", "promtool", "promtool_test"),
};
export const NGINX_STATUS = Object.fromEntries(
  recorded(RUN, "nginx", "status_counts")
    .split(",")
    .map((pair) => pair.split(":").map(Number) as [number, number]),
) as Record<number, number>;

/** The 60-day model. */
export const MODEL = {
  days: 60,
  perDay: 100_000,
  baseBad: 20,
  /** 0-based day index to its extra bad requests. */
  incidents: { 26: 2_000, 40: 600 } as Readonly<Record<number, number>>,
  objective: 0.999,
  rollingDays: 28,
  calendarDays: 30,
} as const;
export const DAYS: readonly Counts[] = Array.from({ length: MODEL.days }, (_, day) => {
  const bad = MODEL.baseBad + (MODEL.incidents[day] ?? 0);
  return { good: MODEL.perDay - bad, valid: MODEL.perDay };
});
/** Each day's SLI over the rolling window and over the calendar period so far. */
export const WINDOW_SLI = DAYS.map((_, day) => ({
  day,
  rolling: ratio(rolling(DAYS, day, MODEL.rollingDays)),
  calendar: ratio(calendarToDate(DAYS, day, MODEL.calendarDays)),
}));
/** 0-based days on which each window was under the objective. */
export const MISSED = {
  rolling: WINDOW_SLI.filter((d) => d.rolling < MODEL.objective).map((d) => d.day),
  calendar: WINDOW_SLI.filter((d) => d.calendar < MODEL.objective).map((d) => d.day),
};

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_200,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the whole run drawn. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};

/** The service's own cumulative counts every second from 1 s. */
export const APP_CUMULATIVE = appValid
  .filter((p) => p.s <= END_S)
  .map((p) => ({ s: p.s, valid: p.v, bad: appBad.find((b) => b.s === p.s)?.v ?? 0 }));
