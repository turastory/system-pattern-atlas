/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the recorded route case on PostgreSQL 17.
 * - Start: a primary takes 10 orders a second; r1 replays at once, r2 replays 2 s late.
 * - Event: readReplica.ts routes reads to replicas within a lag limit: 5 s at first, then 1 s,
 *   then 1 s with r1 stopped.
 * - Notice: with the 5 s limit every second read lands on r2 and is 19 orders behind (red);
 *   with 1 s, r2 gets no reads; with r1 stopped too, reads fall back to the primary.
 */

/**
 * The read-replica scenes mix two sources:
 * - The route and failover chapters replay recorded runs (research/verify/read-replica, copied to
 *   evidence/verify/read-replica/results.tsv). This module turns those rows into scene state.
 * - The load chapters (one server; writes on every replica) use LOAD_MODEL, a small model of
 *   server capacity. Its numbers are not measurements.
 */

export interface RecordedRow {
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
  readonly image: string;
  readonly version: string;
  readonly rows: readonly RecordedRow[];
}

/* ---------- Route (recorded) ---------- */

export type ReadNode = "primary" | "r1" | "r2";
export type RoutePhase = "lenient" | "strict" | "r1-down";
export const ROUTE_PHASES: readonly RoutePhase[] = ["lenient", "strict", "r1-down"];

export interface RoutedRead {
  readonly phase: RoutePhase;
  readonly at: number;
  readonly node: ReadNode;
  /** Orders the read was missing compared with the primary at that moment. */
  readonly behind: number;
}

export interface Refresh {
  readonly phase: RoutePhase;
  readonly at: number;
  /** Replay lag in ms per standby; absent when it was not connected. */
  readonly lags: Readonly<Partial<Record<"r1" | "r2", number>>>;
  readonly maxLagMs: number;
}

export interface RouteRun {
  readonly reads: readonly RoutedRead[];
  readonly refreshes: readonly Refresh[];
  /** When r1 was stopped. */
  readonly stoppedAt: number;
  /** Recorded ms the run spans. */
  readonly endsAt: number;
}

const num = (value: number | null, what: string): number => {
  if (value === null) throw new Error(`missing ${what}`);
  return value;
};

export function routeRunOf(data: RecordedData): RouteRun {
  const rows = data.rows.filter((row) => row.case === "route");
  const reads = rows
    .filter((row) => row.step.startsWith("read."))
    .map((row) => ({
      phase: row.phase as RoutePhase,
      at: num(row.tMs, row.step),
      node: row.node as ReadNode,
      behind: Number(row.value),
    }));
  const refreshes = rows
    .filter((row) => row.step === "refresh")
    .map((row) => {
      const lags: Partial<Record<"r1" | "r2", number>> = {};
      for (const part of row.value.split(" ")) {
        const [name, value] = part.split("=");
        if ((name === "r1" || name === "r2") && value !== "absent") lags[name] = Number(value);
      }
      return {
        phase: row.phase as RoutePhase,
        at: num(row.tMs, "refresh"),
        lags,
        maxLagMs: Number(/max_lag_ms=(\d+)/.exec(row.note)?.[1] ?? 0),
      };
    });
  const stop = rows.find((row) => row.step === "stop-r1");
  const last = reads.at(-1);
  return {
    reads,
    refreshes,
    stoppedAt: num(stop?.tMs ?? null, "stop-r1"),
    endsAt: (last?.at ?? 0) + 200,
  };
}

export interface RouteState {
  readonly started: readonly RoutedRead[];
  readonly latest: RoutedRead | null;
  readonly refresh: Refresh | null;
  readonly r1Down: boolean;
  readonly staleReads: number;
}

export function routeStateAt(run: RouteRun, ms: number): RouteState {
  const started = run.reads.filter((read) => read.at <= ms);
  const refresh = run.refreshes.filter((item) => item.at <= ms).at(-1) ?? null;
  return {
    started,
    latest: started.at(-1) ?? null,
    refresh,
    r1Down: ms >= run.stoppedAt,
    staleReads: started.filter((read) => read.behind > 0).length,
  };
}

/* ---------- Failover (recorded) ---------- */

export interface FailoverRun {
  /** Orders the primary had committed when it was killed. */
  readonly onPrimary: number;
  /** Orders before r1 stopped receiving WAL. */
  readonly before: number;
  /** Orders each standby showed just before the kill (r2 replays 2 s late). */
  readonly beforePromote: Readonly<Record<"r1" | "r2", number>>;
  /** Orders each standby had once promoted. */
  readonly promoted: Readonly<Record<"r1" | "r2", number>>;
  /** The server DATABASE_URL reached after r2 was promoted. */
  readonly writeUrlReached: string;
}

export function failoverRunOf(data: RecordedData): FailoverRun {
  const rows = data.rows.filter((row) => row.case === "failover");
  const find = (step: string, node?: string) => {
    const row = rows.find(
      (item) => item.step === step && (node === undefined || item.node === node),
    );
    if (!row) throw new Error(`failover has no ${step} ${node ?? ""}`);
    return row;
  };
  const commit = find("commit");
  return {
    onPrimary: Number(commit.value),
    before: Number(/\((\d+) before\)/.exec(commit.note)?.[1] ?? 0),
    beforePromote: {
      r1: Number(find("count-before-promote", "r1").value),
      r2: Number(find("count-before-promote", "r2").value),
    },
    promoted: { r1: Number(find("promote", "r1").value), r2: Number(find("promote", "r2").value) },
    writeUrlReached: find("write-url").node,
  };
}

/** The failover scene steps through the recorded run at this pace, in scene ms per step. */
export const FAILOVER_STEPS = [
  "steady",
  "detach",
  "commit",
  "kill",
  "promote-r2",
  "promote-r1",
] as const;
export type FailoverStep = (typeof FAILOVER_STEPS)[number];
export const FAILOVER_STEP_MS = 1_100;

export interface FailoverState {
  readonly step: FailoverStep;
  /** Orders each server shows at this step; null when the server is gone. */
  readonly counts: Readonly<Record<"primary" | "r1" | "r2", number | null>>;
  readonly r1Receiving: boolean;
  readonly primaryAlive: boolean;
  readonly promoted: readonly ("r1" | "r2")[];
}

export function failoverStateAt(run: FailoverRun, ms: number): FailoverState {
  const index = Math.min(FAILOVER_STEPS.length - 1, Math.floor(ms / FAILOVER_STEP_MS));
  const step = FAILOVER_STEPS[index] ?? "steady";
  const at = (name: FailoverStep) => index >= FAILOVER_STEPS.indexOf(name);
  return {
    step,
    counts: {
      primary: at("kill") ? null : at("commit") ? run.onPrimary : run.before,
      r1: at("promote-r1") ? run.promoted.r1 : at("commit") ? run.beforePromote.r1 : run.before,
      r2: at("promote-r2") ? run.promoted.r2 : at("commit") ? run.beforePromote.r2 : run.before,
    },
    r1Receiving: !at("detach"),
    primaryAlive: !at("kill"),
    promoted: [
      ...(at("promote-r2") ? ["r2" as const] : []),
      ...(at("promote-r1") ? ["r1" as const] : []),
    ],
  };
}

/** Orders a promoted standby is missing compared with the dead primary. */
export const lostOf = (run: FailoverRun, node: "r1" | "r2"): number =>
  run.onPrimary - run.promoted[node];

/* ---------- Load (model) ---------- */

/**
 * A model of server capacity, not a measurement. Every server can do CAPACITY units of work a
 * second. A read costs 1 unit on the server that serves it. A write costs 1 unit on the primary
 * and 1 unit on every replica, which replays it. Reads are split evenly over the replicas, or all
 * go to the primary when there are none.
 */
export const CAPACITY = 100;

export interface LoadParams {
  readonly replicas: number;
  /** Reads per second at the start and at the end of the scene. */
  readonly reads: readonly [number, number];
  /** Writes per second at the start and at the end of the scene. */
  readonly writes: readonly [number, number];
}

export type LoadScene = "single" | "cost";

export const LOAD_MODEL: Readonly<Record<LoadScene, LoadParams>> = {
  single: { replicas: 0, reads: [20, 140], writes: [20, 20] },
  cost: { replicas: 2, reads: [120, 120], writes: [10, 70] },
};

export interface NodeLoad {
  readonly name: string;
  readonly reads: number;
  readonly writes: number;
  /** (reads + writes) / CAPACITY; above 1 the server cannot keep up. */
  readonly utilization: number;
}

/** Loads at share `t` (0 to 1) of the scene. */
export function loadAt(params: LoadParams, t: number): readonly NodeLoad[] {
  const lerp = ([from, to]: readonly [number, number]) => from + (to - from) * t;
  const reads = lerp(params.reads);
  const writes = lerp(params.writes);
  const primaryReads = params.replicas === 0 ? reads : 0;
  const replicaReads = params.replicas === 0 ? 0 : reads / params.replicas;
  const node = (name: string, served: number): NodeLoad => ({
    name,
    reads: served,
    writes,
    utilization: (served + writes) / CAPACITY,
  });
  return [
    node("primary", primaryReads),
    ...Array.from({ length: params.replicas }, (_, index) => node(`r${index + 1}`, replicaReads)),
  ];
}

/** The share of the scene at which a server first goes over capacity, or null if none does. */
export function overloadAt(params: LoadParams): number | null {
  for (let step = 0; step <= 100; step++) {
    if (loadAt(params, step / 100).some((load) => load.utilization > 1)) return step / 100;
  }
  return null;
}

/* ---------- Scenes ---------- */

export type SceneId = "single" | "split" | "max-lag" | "failover" | "cost";
export const SCENE_IDS: readonly SceneId[] = ["single", "split", "max-lag", "failover", "cost"];

/** Scene length in scene ms, before the hold at the end. */
export const LOAD_SCENE_MS = 6_000;
/** Route scenes play recorded time this many times slower. */
export const ROUTE_SLOW = 2.5;

/** Which recorded phases a route scene shows. */
export const ROUTE_SCENE_PHASES: Readonly<Record<"split" | "max-lag", readonly RoutePhase[]>> = {
  split: ["lenient"],
  "max-lag": ["strict", "r1-down"],
};

/** The recorded ms window a route scene shows. */
export function routeWindow(
  run: RouteRun,
  scene: "split" | "max-lag",
): { readonly from: number; readonly to: number } {
  const phases = ROUTE_SCENE_PHASES[scene];
  const reads = run.reads.filter((read) => phases.includes(read.phase));
  const from = Math.max(0, (reads[0]?.at ?? 0) - 50);
  return { from, to: (reads.at(-1)?.at ?? from) + 150 };
}

/** How each scene ends, as its chapter tells it. */
export type Outcome = "overloaded" | "stale-reads" | "fell-back" | "lost-commits";

export function outcomeOf(data: RecordedData, scene: SceneId): Outcome {
  switch (scene) {
    case "single":
    case "cost":
      return overloadAt(LOAD_MODEL[scene]) === null ? "fell-back" : "overloaded";
    case "split":
      return routeRunOf(data).reads.some((read) => read.phase === "lenient" && read.behind > 0)
        ? "stale-reads"
        : "fell-back";
    case "max-lag":
      return routeRunOf(data).reads.at(-1)?.node === "primary" ? "fell-back" : "stale-reads";
    case "failover":
      return lostOf(failoverRunOf(data), "r1") > 0 ? "lost-commits" : "fell-back";
  }
}

/** The card loops the whole recorded route case. */
export const THUMBNAIL_SCENARIO = {
  slow: 2,
  hold: 1_400,
} as const;
