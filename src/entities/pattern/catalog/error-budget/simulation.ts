/**
 * An error budget over one recorded run (research/verify/error-budget, copied to recordedRuns.ts),
 * counted and enforced with errorBudget.ts.
 *
 * The run is local, on one machine: every container shares a colima VM (4 vCPUs) on a 14-core
 * host. A Go service (client_golang v1.25.0) gets 40 requests a second, 200 from 100 s to 200 s,
 * then 40 again, for 300 s; Prometheus 3.8.0 scrapes it every second. The SLO window is shrunk to
 * the run: 99% of its requests must succeed. Three incidents:
 * - quiet, 40 s for 1 s: every request fails with 500, while traffic is low;
 * - peak, 140 s for 1 s: the same outage while traffic is high;
 * - partial, 160 s to 180 s: every 50th request fails (2%).
 * The load generator counts good and bad requests in each second; those counts are the ledger.
 *
 * The release schedule in RELEASES is a model, not part of the run: changes asked for at fixed
 * seconds, decided by the example policy against the budget used so far.
 *
 * Thumbnail scenario (stage.ts THUMB):
 * - Bad requests so far climb over the 300 s run toward the dashed budget line.
 * - The quiet outage adds a small step, the peak outage a large one, the partial incident a slope.
 * - The line turns red where it passes the budget, during the partial incident.
 */
import { RECORDED } from "@/entities/pattern/catalog/error-budget/recordedRuns";
import {
  allowed,
  type Change,
  downtimeMinutes,
  exhaustedAt,
  isBadWindow,
  isReleaseAllowed,
  ledgers,
  needsPostmortem,
  type Window,
} from "@/snippets/error-budget/errorBudget";

export type SceneId = "budget" | "spend" | "count" | "policy";

/** The value of `metric` recorded by `node` in `run`. */
export function recorded(run: string, node: string, metric: string): string {
  const found = RECORDED.rows.find(
    (row) => row.run === run && row.node === node && row.metric === metric,
  );
  if (!found) throw new Error(`no recorded row ${run} ${node} ${metric}`);
  return found.value;
}
const RUN = "eb/incidents";
const list = (metric: string) => recorded(RUN, "load", metric).split(",").map(Number);
/** "bad=40 requests_share=0.142852 ..." as numbers by name. */
const fields = (metric: string) =>
  Object.fromEntries(
    recorded(RUN, "derived", metric)
      .split(" ")
      .map((pair) => pair.split("=") as [string, string])
      .map(([k, v]) => [k, Number(v)]),
  ) as Record<string, number>;

export const END_S = 300;
export const OBJECTIVE = 0.99;

/** Each second of the run as the load generator counted it. */
export const SECONDS: readonly Window[] = (() => {
  const ok = list("ok_per_second");
  const bad = list("bad_per_second");
  return ok.map((o, s) => ({ requests: o + bad[s]!, bad: bad[s]! }));
})();

export const LEDGER = ledgers(SECONDS, OBJECTIVE);
export const BUDGET = {
  requests: allowed(OBJECTIVE, LEDGER.requests.eligible),
  windows: allowed(OBJECTIVE, LEDGER.windows.eligible),
};

export const INCIDENTS = ["quiet", "peak", "partial"] as const;
export type Incident = (typeof INCIDENTS)[number];
/** Seconds from the load start: [start, end] of each incident. */
export const WINDOW: Record<Incident, readonly [number, number]> = {
  quiet: [40, 41],
  peak: [140, 141],
  partial: [160, 180],
};
/** Bad requests and bad 1 s windows of each incident, counted from its second before to after. */
export const SPENT: Record<
  Incident,
  { readonly bad: number; readonly badWindows: number; readonly isPostmortem: boolean }
> = Object.fromEntries(
  INCIDENTS.map((incident) => {
    const [from, to] = WINDOW[incident];
    const secs = SECONDS.slice(from - 1, to + 2);
    const bad = secs.reduce((s, w) => s + w.bad, 0);
    return [
      incident,
      {
        bad,
        badWindows: secs.filter((w) => isBadWindow(w, OBJECTIVE)).length,
        isPostmortem: needsPostmortem(LEDGER.requests, bad),
      },
    ];
  }),
) as never;

/** The recorded run's own derived rows, for the tests to compare against. */
export const DERIVED = {
  requests: fields("requests"),
  windows: fields("windows"),
  quiet: fields("incident_quiet"),
  peak: fields("incident_peak"),
  partial: fields("incident_partial"),
};

/** Bad requests and bad windows so far, at the end of each second. */
export const SO_FAR = (() => {
  let bad = 0;
  let windows = 0;
  return SECONDS.map((w, s) => {
    bad += w.bad;
    if (isBadWindow(w, OBJECTIVE)) windows++;
    return { s: s + 1, bad, windows };
  });
})();

/** The second in which each count went over its budget. */
export const EXHAUSTED = {
  requests: exhaustedAt(
    SECONDS.map((w) => w.bad),
    BUDGET.requests,
  ),
  windows: exhaustedAt(
    SECONDS.map((w) => (isBadWindow(w, OBJECTIVE) ? 1 : 0)),
    BUDGET.windows,
  ),
};

/** Changes asked for during the run (a model): the policy decides each on the budget so far. */
export const RELEASES: readonly { readonly s: number; readonly change: Change }[] = [
  { s: 20, change: "feature" },
  { s: 70, change: "feature" },
  { s: 120, change: "feature" },
  { s: 150, change: "feature" },
  { s: 190, change: "feature" },
  { s: 225, change: "feature" },
  { s: 255, change: "p0-fix" },
  { s: 288, change: "feature" },
];
export const DECISIONS = RELEASES.map((release) => ({
  ...release,
  isAllowed: isReleaseAllowed(
    { ...LEDGER.requests, bad: SO_FAR[release.s - 1]!.bad },
    release.change,
  ),
}));

/** Minutes of a 30-day window each objective allows. */
export const TABLE = [0.99, 0.999, 0.9999].map((objective) => ({
  objective,
  minutes: downtimeMinutes(objective, 30),
}));

export const ENV = {
  cores: Number(recorded("eb/env", "host", "cores")),
  vmCpus: Number(recorded("eb/env", "host", "docker_vm").split(" ")[0]),
  prometheus: recorded("eb/env", "prometheus", "prometheus_build_info"),
  clientGolang: recorded("eb/env", "app", "client_golang"),
  promtoolTest: recorded("eb/promtool", "promtool", "promtool_test"),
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
