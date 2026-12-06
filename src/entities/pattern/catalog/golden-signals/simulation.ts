/**
 * The four golden signals as one recorded run (research/verify/golden-signals, copied to
 * recordedRuns.ts). A local run on one machine: every container shares a colima VM (4 vCPUs) on a
 * 14-core host. A Go service (client_golang v1.25.0, 8 workers, about 20 ms of work a request)
 * sits behind nginx; Prometheus 3.8.0 scrapes it every second; an open-loop load generator sends
 * 100 requests a second through nginx. Four incidents come one at a time:
 * - latency, 20 s to 50 s: 20% of requests wait 150 ms more on the backend;
 * - errors, 70 s to 100 s: 40% of requests fail at once with 500;
 * - traffic, 120 s to 150 s: 250 requests a second;
 * - saturation, 170 s to 230 s: the rate climbs from 100 to 420 a second.
 * Every signal is read over 10 s windows, one point every 2 s.
 *
 * Thumbnail scenario (stage.ts THUMB):
 * - Four rows, one per signal, draw the whole 250 s run from left to right.
 * - Each incident turns a different row red where it crosses its alert threshold.
 * - In the last incident the saturation row turns red before the latency row.
 */
import { RECORDED } from "@/entities/pattern/catalog/golden-signals/recordedRuns";

export type SceneId = "latency" | "errors" | "split" | "traffic" | "saturation" | "matrix";

export const SIGNALS = ["latency", "traffic", "errors", "saturation"] as const;
export type Signal = (typeof SIGNALS)[number];
export const INCIDENTS = ["latency", "errors", "traffic", "saturation"] as const;
export type Incident = (typeof INCIDENTS)[number];

/** The value of `metric` recorded by `node` in `run`. */
export function recorded(run: string, node: string, metric: string): string {
  const found = RECORDED.rows.find(
    (row) => row.run === run && row.node === node && row.metric === metric,
  );
  if (!found) throw new Error(`no recorded row ${run} ${node} ${metric}`);
  return found.value;
}
const RUN = "gs/incidents";
const derived = (metric: string) => Number(recorded(RUN, "derived", metric));
const list = (node: string, metric: string) => recorded(RUN, node, metric).split(",").map(Number);

/** One point of a signal: `s` seconds from the load start. NaN while there was nothing to read. */
export interface Point {
  readonly s: number;
  readonly v: number;
}
const series = (metric: string): Point[] =>
  recorded(RUN, "prometheus", metric)
    .split(",")
    .map((pair) => {
      const [s, v] = pair.split(":");
      return { s: Number(s), v: Number(v) };
    });

export const SERIES = {
  p99Ok: series("p99_ok"),
  p50Ok: series("p50_ok"),
  p50Error: series("p50_error"),
  p50All: series("p50_all"),
  avgAll: series("avg_all"),
  avgOk: series("avg_ok"),
  traffic: series("traffic"),
  errorRatio: series("error_ratio"),
  utilization: series("utilization"),
  queued: series("queued"),
};

/** The series each golden signal reads, and its alert threshold (golden-rules.yml). */
export const SIGNAL_SERIES: Record<Signal, readonly Point[]> = {
  latency: SERIES.p99Ok,
  traffic: SERIES.traffic,
  errors: SERIES.errorRatio,
  saturation: SERIES.utilization,
};
export const THRESHOLD: Record<Signal, number> = {
  latency: 0.1,
  traffic: 150,
  errors: 0.01,
  saturation: 0.8,
};
const DERIVED_NAME: Record<Signal, string> = {
  latency: "p99_ok",
  traffic: "traffic",
  errors: "error_ratio",
  saturation: "utilization",
};

/** Seconds from the load start: [start, end] of each incident. */
export const WINDOW: Record<Incident, readonly [number, number]> = {
  latency: [20, 50],
  errors: [70, 100],
  traffic: [120, 150],
  saturation: [170, 230],
};
export const END_S = 250;

const cross = (incident: Incident, signal: Signal) => {
  const value = recorded(RUN, "derived", `${incident}_${DERIVED_NAME[signal]}_cross_s`);
  return value === "none" ? null : Number(value);
};
/** Seconds after the incident started when each signal first crossed its threshold. */
export const CROSS = Object.fromEntries(
  INCIDENTS.map((incident) => [
    incident,
    Object.fromEntries(SIGNALS.map((signal) => [signal, cross(incident, signal)])),
  ]),
) as Record<Incident, Record<Signal, number | null>>;

/** The largest value of each signal from an incident's start to 10 s after its end. */
export const PEAK = Object.fromEntries(
  INCIDENTS.map((incident) => [
    incident,
    Object.fromEntries(
      SIGNALS.map((signal) => [signal, derived(`${incident}_${DERIVED_NAME[signal]}_peak`)]),
    ),
  ]),
) as Record<Incident, Record<Signal, number>>;

/** Means from 10 s to 20 s, before any incident. */
export const BASELINE = {
  p99Ok: derived("baseline_p99_ok"),
  p50Ok: derived("baseline_p50_ok"),
  avgAll: derived("baseline_avg_all"),
  traffic: derived("baseline_traffic"),
  utilization: derived("baseline_utilization"),
};

/** Means over the error incident (82 s to 100 s, once the 10 s windows were inside it). */
export const SPLIT = {
  avgAll: derived("errors_avg_all_mean"),
  avgOk: derived("errors_avg_ok_mean"),
  p50All: derived("errors_p50_all_mean"),
  p50Ok: derived("errors_p50_ok_mean"),
  p50Error: derived("errors_p50_error_mean"),
};

export const LATENCY_INCIDENT = {
  p50Ok: derived("latency_p50_ok_mean"),
};

export const SATURATION = {
  queuedPeak: derived("saturation_queued_peak"),
  /** Requests the load generator sent in each second (all were answered). */
  sentPerSecond: list("load", "ok_per_second"),
};

/** Points over a threshold outside the incidents, per signal. */
export const QUIET = Object.fromEntries(
  SIGNALS.map((signal) => [signal, derived(`quiet_${DERIVED_NAME[signal]}_over`)]),
) as Record<Signal, number>;

export const LOAD = {
  ok: Number(recorded(RUN, "load", "ok")),
  failed: Number(recorded(RUN, "load", "failed")),
};

export const ENV = {
  cores: Number(recorded("gs/env", "host", "cores")),
  vmCpus: Number(recorded("gs/env", "host", "docker_vm").split(" ")[0]),
  prometheus: recorded("gs/env", "prometheus", "prometheus_build_info"),
  clientGolang: recorded("gs/env", "app", "client_golang"),
  nginx: recorded("gs/env", "nginx", "nginx_version"),
  promtoolTest: recorded("gs/promtool", "promtool", "promtool_test"),
};

/** The points of `points` from `from` to `to` seconds. */
export function between(points: readonly Point[], from: number, to: number): Point[] {
  return points.filter((p) => p.s >= from && p.s <= to);
}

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
