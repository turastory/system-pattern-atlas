/**
 * Cause-based and symptom-based alerts on one recorded run (research/verify/symptom-based-alerting,
 * copied to recordedRuns.ts). A local run on one machine: every container shares a colima VM
 * (4 vCPUs) on a 14-core host. Three replicas of a Go service (1 CPU each) call one dependency
 * and sit behind nginx, which retries the next replica on a connection error. A load generator
 * sends 100 requests a second through nginx and measures what it got (job "edge"); Prometheus
 * 3.8.0 scrapes everything and evaluates rules every second, with time compressed to 20 s
 * windows. Three incidents come one at a time:
 * - cpu, 40 s to 100 s: replica 1 runs a CPU loop beside its requests;
 * - dep, 140 s to 200 s: the dependency answers 503 to 30% of lookups;
 * - replica, 240 s to 300 s: replica 2's process is killed and kept down.
 * Cause rules page on CPU, a target down and requests in flight; symptom rules page on the
 * client's error ratio and p99.
 *
 * Thumbnail scenario (stage.ts THUMB):
 * - The client's error ratio over the 330 s run: flat, then one bump in the middle incident.
 * - A cause row lights up in the first and last incidents, where users saw nothing.
 * - A symptom row lights up only in the middle incident, where requests failed.
 */
import { RECORDED } from "@/entities/pattern/catalog/symptom-based-alerting/recordedRuns";

export type SceneId = "cpu" | "replica" | "dep" | "matrix";

export const INCIDENTS = ["cpu", "dep", "replica"] as const;
export type Incident = (typeof INCIDENTS)[number];
export const KINDS = ["cause", "symptom"] as const;
export type Kind = (typeof KINDS)[number];
export const REPLICAS = ["sa-app-1", "sa-app-2", "sa-app-3"] as const;

/** The value of `metric` recorded by `node` in `run`. */
export function recorded(run: string, node: string, metric: string): string {
  const found = RECORDED.rows.find(
    (row) => row.run === run && row.node === node && row.metric === metric,
  );
  if (!found) throw new Error(`no recorded row ${run} ${node} ${metric}`);
  return found.value;
}
const RUN = "sa/cases";
const derived = (metric: string) => Number(recorded(RUN, "derived", metric));

/** One point: `s` seconds from the load start. */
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
  errorRatio: series("error_ratio"),
  p99: series("p99"),
  cpu: Object.fromEntries(REPLICAS.map((r) => [r, series(`cpu_${r}`)])),
  up: Object.fromEntries([...REPLICAS, "sa-dep"].map((r) => [r, series(`up_${r}`)])),
  served: Object.fromEntries(REPLICAS.map((r) => [r, series(`served_${r}`)])),
} as {
  readonly errorRatio: Point[];
  readonly p99: Point[];
  readonly cpu: Record<string, Point[]>;
  readonly up: Record<string, Point[]>;
  readonly served: Record<string, Point[]>;
};

/** Seconds from the load start: [start, end] of each incident. */
export const WINDOW: Record<Incident, readonly [number, number]> = {
  cpu: [40, 100],
  dep: [140, 200],
  replica: [240, 300],
};
export const END_S = 330;

/** The rules' thresholds, as in the run (CPU in cores of the replica's 1-CPU limit). */
export const THRESHOLD = { cpu: 0.8, errorRatio: 0.01, p99: 0.25 } as const;

export interface Page {
  readonly alert: string;
  readonly kind: Kind;
  readonly instance: string;
  readonly from: number;
  readonly to: number;
  readonly incident: Incident | "none";
}
/** Every firing run of every alert in the run. */
export const PAGES: readonly Page[] = RECORDED.rows
  .filter((row) => row.run === RUN && row.node === "alerts" && row.metric === "firing")
  .map((row) => {
    const [alert, kind, instance, span, incident] = row.value.split(" ");
    const [from, to] = span!.split(":").map(Number);
    return {
      alert: alert!,
      kind: kind as Kind,
      instance: instance!,
      from: from!,
      to: to!,
      incident: incident as Incident | "none",
    };
  });

/** Pages per incident and kind, and outside the incidents. */
export const PAGE_COUNT = Object.fromEntries(
  [...INCIDENTS, "none"].map((incident) => [
    incident,
    Object.fromEntries(KINDS.map((kind) => [kind, derived(`${incident}_${kind}_pages`)])),
  ]),
) as Record<Incident | "none", Record<Kind, number>>;

/** What users got in each incident (to 10 s after it), from the client's own counts. */
export const USERS = Object.fromEntries(
  INCIDENTS.map((incident) => [
    incident,
    {
      bad: Number(recorded(RUN, "load", `${incident}_bad`)),
      sent: Number(recorded(RUN, "load", `${incident}_sent`)),
      errorRatioPeak: derived(`${incident}_error_ratio_peak`),
      p99Peak: derived(`${incident}_p99_peak`),
    },
  ]),
) as Record<
  Incident,
  {
    readonly bad: number;
    readonly sent: number;
    readonly errorRatioPeak: number;
    readonly p99Peak: number;
  }
>;

export const BASELINE_P99 = derived("baseline_p99");
export const CPU_PEAK = derived("cpu_cpu_sa-app-1_peak");
export const LOAD = {
  ok: Number(recorded(RUN, "load", "ok")),
  bad: Number(recorded(RUN, "load", "bad")),
};

export const ENV = {
  cores: Number(recorded("sa/env", "host", "cores")),
  vmCpus: Number(recorded("sa/env", "host", "docker_vm").split(" ")[0]),
  prometheus: recorded("sa/env", "prometheus", "prometheus_build_info"),
  clientGolang: recorded("sa/env", "app", "client_golang"),
  nginx: recorded("sa/env", "nginx", "nginx_version"),
  promtoolTest: recorded("sa/promtool", "promtool", "promtool_test"),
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
