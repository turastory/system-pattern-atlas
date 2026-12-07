/**
 * Alert strategies for a 99.9% SLO over generated request counts (research/verify/burn-rate-alert,
 * copied to recordedRuns.ts). A local run on one machine: 100 requests a second, each failing
 * with the case's probability (a seeded draw every 15 s), backfilled into Prometheus 3.8.0, which
 * evaluated each strategy's expression every 15 s with no `for`. Cases start after 7 h at 0.02%:
 * - sharp: 20% of requests fail for 30 minutes;
 * - leak: 0.8% fail for 8 hours (burn rate 8);
 * - spike: 5% fail for 3 minutes;
 * - steady: 0.09% fail for 24 hours (burn rate 0.9, within the SLO).
 * Strategies (Google SRE Workbook, "Alerting on SLOs"): threshold (10m ratio >= 0.1%), single
 * (1h burn rate > 14.4), multiburn (1h > 14.4 or 6h > 6), fastpair (1h and 5m > 14.4) and
 * multiwindow (ErrorBudgetBurn in burn-rate-rules.yml: fastpair or 6h and 30m > 6).
 *
 * Thumbnail scenario (stage.ts THUMB):
 * - The sharp outage: the 5m error ratio jumps to 20% for 30 minutes, then drops back.
 * - Two bars light up 4 min 15 s in: the 1h window alone, and the 1h window with a 5m window.
 * - The 1h-only bar keeps paging almost an hour after recovery; the pair stops 4.5 minutes after.
 */
import { RECORDED } from "@/entities/pattern/catalog/burn-rate-alert/recordedRuns";

export type SceneId = "threshold" | "single" | "leak" | "multiwindow" | "matrix";

export const CASES = ["sharp", "leak", "spike", "steady"] as const;
export type Case = (typeof CASES)[number];
export const STRATEGIES = ["threshold", "single", "multiburn", "fastpair", "multiwindow"] as const;
export type Strategy = (typeof STRATEGIES)[number];
export const WINDOWS = ["5m", "10m", "1h", "6h"] as const;
export type RatioWindow = (typeof WINDOWS)[number];

/** The value of `metric` recorded by `node` in `run`. */
export function recorded(run: string, node: string, metric: string): string {
  const found = RECORDED.rows.find(
    (row) => row.run === run && row.node === node && row.metric === metric,
  );
  if (!found) throw new Error(`no recorded row ${run} ${node} ${metric}`);
  return found.value;
}
const RUN = "br/cases";
const num = (node: string, metric: string): number | null => {
  const value = recorded(RUN, node, metric);
  return value === "none" ? null : Number(value);
};

/** One point: `s` seconds from the case start, `v` the error ratio (0 to 1). */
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

/** Error ratio over each window around each case. */
export const RATIO = Object.fromEntries(
  CASES.map((c) => [c, Object.fromEntries(WINDOWS.map((w) => [w, series(`${c}_ratio_${w}`)]))]),
) as Record<Case, Record<RatioWindow, Point[]>>;

/** [from, to) seconds from the case start while a strategy was firing. */
export type Interval = readonly [number, number];

export interface Outcome {
  readonly firing: readonly Interval[];
  /** Seconds from the case start to the first firing evaluation; null when it never fired. */
  readonly detectS: number | null;
  /** Seconds from the case end until the alert stopped firing. */
  readonly resetS: number | null;
  /** Separate firing runs over the whole 36 h. */
  readonly episodes: number;
  readonly firingS: number;
  /** Share of the 30-day budget the case had spent when the alert first fired. */
  readonly budgetAtDetect: number | null;
}

const outcome = (strategy: Strategy, c: Case): Outcome => {
  const firing = recorded(RUN, strategy, `${c}_firing`);
  return {
    firing:
      firing === "none"
        ? []
        : firing.split(",").map((pair) => pair.split(":").map(Number) as [number, number]),
    detectS: num(strategy, `${c}_detect_s`),
    resetS: num(strategy, `${c}_reset_s`),
    episodes: Number(recorded(RUN, strategy, `${c}_episodes`)),
    firingS: Number(recorded(RUN, strategy, `${c}_firing_s`)),
    budgetAtDetect:
      num(strategy, `${c}_detect_s`) === null ? null : num(strategy, `${c}_budget_at_detect`),
  };
};

export const OUTCOME = Object.fromEntries(
  STRATEGIES.map((strategy) => [
    strategy,
    Object.fromEntries(CASES.map((c) => [c, outcome(strategy, c)])),
  ]),
) as Record<Strategy, Record<Case, Outcome>>;

/** Each case: error probability, minutes, and the share of the 30-day budget it spent. */
export const CASE = Object.fromEntries(
  CASES.map((c) => {
    const [, p, minutes] = recorded(RUN, "generator", `case_${c}`).match(
      /p=([\d.]+) for (\d+) min/,
    )!;
    return [
      c,
      {
        p: Number(p),
        minutes: Number(minutes),
        budgetSpent: Number(recorded(RUN, "generator", `${c}_budget_spent`)),
      },
    ];
  }),
) as Record<Case, { readonly p: number; readonly minutes: number; readonly budgetSpent: number }>;

/** Error ratio over the 24 h of the steady case. */
export const STEADY_RATIO_24H = Number(recorded(RUN, "prometheus", "steady_ratio_24h"));

/** The error ratio each strategy compares against (99.9% SLO, budget 0.1%). */
export const LINE = {
  threshold: 0.001,
  fast: 14.4 * 0.001,
  slow: 6 * 0.001,
} as const;

export const ENV = {
  cores: Number(recorded("br/env", "host", "cores")),
  vmCpus: Number(recorded("br/env", "host", "docker_vm").split(" ")[0]),
  prometheus: recorded("br/env", "prometheus", "prometheus_build_info"),
  promtoolTest: recorded("br/promtool", "promtool", "promtool_test"),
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
