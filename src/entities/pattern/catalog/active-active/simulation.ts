/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the recorded nginx run at 60 requests a second.
 * - Start: nginx splits requests between b1 and b2; each runs at about 30% utilization.
 * - Event: the backend process in b2 is killed at 6 s.
 * - Notice: b2's meter drops to nothing and b1's doubles to about 60%; no request fails.
 */

/**
 * The active-active scenes mix two sources:
 * - The load balancer and conflict chapters replay recorded runs (research/verify/active-active,
 *   copied to evidence/verify/active-active/results.tsv). This module turns rows into scene state.
 * - The latency chapter uses LATENCY_MODEL, a fixed timeline of one write. Its numbers are not
 *   measurements.
 */

export interface RecordedRow {
  readonly image: string;
  readonly case: string;
  readonly phase: string;
  readonly step: string;
  readonly tMs: number | null;
  readonly node: string;
  readonly result: string;
  readonly value: string;
  readonly note: string;
}

export interface RecordedData {
  readonly date: string;
  readonly rows: readonly RecordedRow[];
}

/* ---------- Load balancer (recorded) ---------- */

export type Backend = "b1" | "b2";
export const BACKENDS: readonly Backend[] = ["b1", "b2"];

/** Requests that started in one recorded window, and their latency in ms. */
export interface LbWindow {
  readonly end: number;
  readonly served: Readonly<Record<Backend, number>>;
  readonly errors: number;
  readonly p50: number | null;
  readonly p95: number | null;
}

export interface UtilSample {
  readonly at: number;
  /** Busy CPU seconds per second; null when the backend did not answer /stats. */
  readonly util: Readonly<Record<Backend, number | null>>;
}

export interface LbRun {
  readonly rate: number;
  readonly killAt: number;
  readonly windows: readonly LbWindow[];
  readonly samples: readonly UtilSample[];
  /** survivorUtilization (activeActive.ts) for b1 from the utilization before the kill. */
  readonly predicted: number;
  /** nginx error log lines in the run: refused connects to b2, timeouts to b1, no live upstreams. */
  readonly log: {
    readonly refusedB2: number;
    readonly timeoutsB1: number;
    readonly noLive: number;
  };
  readonly endsAt: number;
}

const numberIn = (text: string, key: string): number | null => {
  const match = new RegExp(`${key}=([\\d.]+)`).exec(text);
  return match?.[1] === undefined ? null : Number(match[1]);
};

export function lbRunOf(data: RecordedData, rate: number): LbRun {
  const rows = data.rows.filter((row) => row.case === "lb" && row.phase === `rate-${rate}`);
  const kill = rows.find((row) => row.step === "kill");
  const predict = rows.find((row) => row.step === "predict");
  if (!kill?.tMs || !predict) throw new Error(`rate ${rate} has no kill or predict row`);
  const windows = rows
    .filter((row) => row.step === "window")
    .map((row) => ({
      end: row.tMs ?? 0,
      served: { b1: numberIn(row.result, "b1") ?? 0, b2: numberIn(row.result, "b2") ?? 0 },
      errors: numberIn(row.result, "errors") ?? 0,
      p50: numberIn(row.value, "p50"),
      p95: numberIn(row.value, "p95"),
    }));
  const times = [...new Set(rows.filter((row) => row.step === "util").map((row) => row.tMs ?? 0))];
  const samples = times.map((at) => {
    const of = (node: string) => {
      const row = rows.find(
        (item) => item.step === "util" && item.tMs === at && item.node === node,
      );
      return row && row.value !== "" ? Number(row.value) : null;
    };
    return { at, util: { b1: of("aa-b1"), b2: of("aa-b2") } };
  });
  const logCount = (node: string, reason: string) =>
    rows
      .filter((row) => row.step === "nginx-log" && row.node === node && row.result.includes(reason))
      .reduce((sum, row) => sum + Number(row.value), 0);
  return {
    rate,
    killAt: kill.tMs,
    windows,
    samples,
    predicted: Number(predict.value),
    log: {
      refusedB2: logCount("aa-b2", "Connection refused"),
      timeoutsB1: logCount("aa-b1", "timed out"),
      noLive: logCount("aa-lb", "no live upstreams"),
    },
    endsAt: windows.at(-1)?.end ?? 0,
  };
}

export interface LbState {
  /** The last finished window at `ms`, if any. */
  readonly window: LbWindow | null;
  readonly util: Readonly<Record<Backend, number>>;
  readonly b2Down: boolean;
  /** nginx sends nothing to b1 any more: every request in the window failed. */
  readonly b1Out: boolean;
  readonly errors: number;
  readonly served: number;
}

export function lbStateAt(run: LbRun, ms: number): LbState {
  const done = run.windows.filter((window) => window.end <= ms);
  const window = done.at(-1) ?? null;
  const sample = run.samples.filter((item) => item.at <= ms).at(-1);
  return {
    window,
    util: { b1: sample?.util.b1 ?? 0, b2: sample?.util.b2 ?? 0 },
    b2Down: ms >= run.killAt,
    b1Out: window !== null && window.served.b1 === 0 && window.errors > 0,
    errors: done.reduce((sum, item) => sum + item.errors, 0),
    served: done.reduce((sum, item) => sum + item.served.b1 + item.served.b2, 0),
  };
}

/** Mean of b1's utilization samples after the kill window, while it still got requests. */
export function utilAfterKill(run: LbRun): number {
  const values = run.samples
    .filter((item) => item.at > run.killAt + 500 && (item.util.b1 ?? 0) > 0)
    .map((item) => item.util.b1 ?? 0);
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
}

/** Median of the windows' p50 latency in [from, to). */
export function medianP50(run: LbRun, from: number, to: number): number {
  const values = run.windows
    .filter((item) => item.end > from && item.end <= to && item.p50 !== null)
    .map((item) => item.p50 ?? 0)
    .sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)] ?? 0;
}

/* ---------- Conflicts (recorded) ---------- */

export type Side = "a" | "b";

export interface ConflictRun {
  readonly version: string;
  /** owner of row 'same' on each side after both wrote their own name and replication caught up. */
  readonly sameKey: Readonly<Record<Side, string>>;
  /** n of row 'counter' on each side after INCREMENTS increments on each side. */
  readonly counter: Readonly<Record<Side, number>>;
  readonly increments: number;
  /** Keys homed on a and on b, and their n on each side afterwards. */
  readonly home: {
    readonly keys: Readonly<Record<Side, string>>;
    readonly counts: Readonly<Record<Side, Readonly<Record<string, number>>>>;
  };
}

export function conflictRunOf(data: RecordedData): ConflictRun {
  const rows = data.rows.filter((row) => row.case === "conflict");
  const find = (phase: string, step: string, node: Side) => {
    const row = rows.find(
      (item) => item.phase === phase && item.step === step && item.node === node,
    );
    if (!row) throw new Error(`conflict has no ${phase} ${step} ${node}`);
    return row;
  };
  const counts = (node: Side) =>
    Object.fromEntries(
      find("home", "read", node)
        .value.split(" ")
        .map((part) => {
          const at = part.lastIndexOf("=");
          return [part.slice(0, at), Number(part.slice(at + 1))];
        }),
    );
  return {
    version: rows[0]?.image ?? "",
    sameKey: { a: find("same-key", "read", "a").value, b: find("same-key", "read", "b").value },
    counter: {
      a: Number(find("counter", "read", "a").value),
      b: Number(find("counter", "read", "b").value),
    },
    increments: Number(find("counter", "write", "a").value),
    home: {
      keys: { a: find("home", "home", "a").value, b: find("home", "home", "b").value },
      counts: { a: counts("a"), b: counts("b") },
    },
  };
}

/** The same-key scene steps through the recorded case at this pace, in scene ms per step. */
export const SAME_KEY_STEPS = ["start", "write", "replicate", "settled"] as const;
export type SameKeyStep = (typeof SAME_KEY_STEPS)[number];
export const STEP_MS = 1_400;

export const sameKeyStepAt = (ms: number): SameKeyStep =>
  SAME_KEY_STEPS[Math.min(SAME_KEY_STEPS.length - 1, Math.floor(ms / STEP_MS))] ?? "start";

/** owner of row 'same' on `side` at a step. */
export function ownerAt(run: ConflictRun, side: Side, step: SameKeyStep): string {
  if (step === "start") return "init";
  if (step === "settled") return run.sameKey[side];
  return side;
}

/* ---------- Latency (model) ---------- */

/**
 * A model of one write, not a measurement: a local commit takes LOCAL_MS; a write that must be
 * confirmed by another region also waits one round trip of RTT_MS.
 */
export const LATENCY_MODEL = { localMs: 2, rttMs: 70 } as const;

export type WriteMode = "async" | "sync";
export const WRITE_MODES: readonly WriteMode[] = ["async", "sync"];

export const writeDoneAt = (mode: WriteMode): number =>
  LATENCY_MODEL.localMs + (mode === "sync" ? LATENCY_MODEL.rttMs : 0);

/** The latency scene shows model ms 0 to LATENCY_SPAN. */
export const LATENCY_SPAN = 100;

/* ---------- Scenes ---------- */

export type SceneId = "split" | "lose-one" | "overload" | "same-key" | "home" | "latency";
export const SCENE_IDS: readonly SceneId[] = [
  "split",
  "lose-one",
  "overload",
  "same-key",
  "home",
  "latency",
];

/** The recorded rate and ms window a load balancer scene shows. */
export const LB_SCENES: Readonly<
  Record<"split" | "lose-one" | "overload", { readonly rate: number; readonly to: number | null }>
> = {
  split: { rate: 60, to: 6_000 },
  "lose-one": { rate: 60, to: null },
  overload: { rate: 120, to: null },
};
/** Load balancer scenes play recorded time this many times faster. */
export const LB_FAST = 2;
/** Conflict and latency scenes last this many scene ms. */
export const HOME_SCENE_MS = 4_000;
export const LATENCY_SCENE_MS = 5_000;

export type Outcome =
  "balanced" | "absorbed" | "all-failed" | "diverged" | "converged" | "slower-writes";

export function outcomeOf(data: RecordedData, scene: SceneId): Outcome {
  switch (scene) {
    case "split":
    case "lose-one":
    case "overload": {
      const run = lbRunOf(data, LB_SCENES[scene].rate);
      const end = LB_SCENES[scene].to ?? run.endsAt;
      const state = lbStateAt(run, end);
      if (state.errors > 0) return "all-failed";
      return state.b2Down ? "absorbed" : "balanced";
    }
    case "same-key": {
      const run = conflictRunOf(data);
      return run.sameKey.a === run.sameKey.b ? "converged" : "diverged";
    }
    case "home": {
      const run = conflictRunOf(data);
      const expected = run.increments;
      return Object.values(run.home.counts).every((side) =>
        Object.values(side).every((n) => n === expected),
      )
        ? "converged"
        : "diverged";
    }
    case "latency":
      return "slower-writes";
  }
}

/** The card loops the recorded 60 requests a second run at this pace. */
export const THUMBNAIL_SCENARIO = { rate: 60, fast: 2, hold: 1_400 } as const;
