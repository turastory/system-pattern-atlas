/*
 * Bad configuration push model: one config store pushes a new version to a fleet of servers,
 * all at once or in waves, and each server applies it when it arrives.
 *
 * Thumbnail scenario (THUMBNAIL_SCENARIO): two fleets of 12 servers get the same bad config
 * at 0.8 s. The top fleet takes it all at once and every server fails within half a second.
 * The bottom fleet takes it in waves of 1, 3 and 8 with a health check: the first server
 * fails, the push stops and that server rolls back. The viewer should notice that the same
 * change takes down 12 servers in one fleet and 1 server, briefly, in the other.
 *
 * Everything is deterministic: no randomness, so `stateAt` is a pure function of time.
 */

/** What the pushed config does to a server that applies it. */
export type ChangeKind =
  /** A correct config: the server switches to the new version. */
  | "good"
  /** Fails the schema (a blank field, a wrong type): a validating server can tell. */
  | "invalid"
  /** Passes the schema but breaks the server at run time (a slow regex, an oversized file). */
  | "runtime-bad";

export interface SimulationParams {
  /** Servers in the fleet. */
  readonly nodes: number;
  /** Servers per wave, in push order; they add up to `nodes`. One wave is a global push. */
  readonly waves: readonly number[];
  /** Wait after a wave starts before the next wave starts (bake time). */
  readonly bakeMs: number;
  /** Servers check the config against its schema and keep the last known good one on failure. */
  readonly validate: boolean;
  /** The pusher watches server health and stops the push and rolls back on a failure. */
  readonly autoHalt: boolean;
  readonly change: ChangeKind;
}

export const TIMING = {
  /** When the push starts. */
  pushAtMs: 800,
  /** Gap between two servers of the same wave getting the config. */
  perNodeMs: 40,
  /** From the first failure until the health check stops the push. */
  detectMs: 400,
  /** From the stop until the failed servers run the previous config again. */
  rollbackMs: 600,
} as const;

/**
 * - `old`: still on the previous config (never reached, or reached after the stop).
 * - `new`: running the new config.
 * - `rejected`: refused the new config and kept the last known good one.
 * - `failed`: applied the new config and stopped serving.
 * - `rolledBack`: failed, then returned to the previous config.
 */
export type NodeStatus = "old" | "new" | "rejected" | "failed" | "rolledBack";

export interface NodeState {
  readonly index: number;
  readonly wave: number;
  /** When the config reaches this server, if the push gets that far. */
  readonly applyAt: number;
  readonly status: NodeStatus;
}

export type Phase =
  | { readonly kind: "idle" }
  | { readonly kind: "pushing"; readonly wave: number; readonly size: number }
  | { readonly kind: "baking"; readonly wave: number }
  | { readonly kind: "halted" }
  | { readonly kind: "rolledBack" }
  | { readonly kind: "done" };

export interface FleetState {
  readonly now: number;
  readonly nodes: readonly NodeState[];
  readonly phase: Phase;
  readonly failed: number;
  readonly updated: number;
  readonly rejected: number;
}

/** When wave `wave` starts. */
export function waveStart(params: SimulationParams, wave: number): number {
  return TIMING.pushAtMs + wave * params.bakeMs;
}

/** Every server's wave and arrival time, in push order. */
export function schedule(params: SimulationParams): { wave: number; applyAt: number }[] {
  return params.waves.flatMap((size, wave) =>
    Array.from({ length: size }, (_, slot) => ({
      wave,
      applyAt: waveStart(params, wave) + slot * TIMING.perNodeMs,
    })),
  );
}

/** What applying the change does to one server. */
export function outcome(params: SimulationParams): "new" | "rejected" | "failed" {
  if (params.change === "good") return "new";
  if (params.change === "invalid") return params.validate ? "rejected" : "failed";
  return "failed";
}

/**
 * When the health check stops the push: `detectMs` after the first failure, or null when it
 * never does (no failure, or no automatic halt).
 */
export function haltAt(params: SimulationParams): number | null {
  if (!params.autoHalt || outcome(params) !== "failed") return null;
  const first = schedule(params)[0];
  return first ? first.applyAt + TIMING.detectMs : null;
}

/** The fleet at time `now` (ms from the start of the run). */
export function stateAt(params: SimulationParams, now: number): FleetState {
  const halt = haltAt(params);
  const rollbackAt = halt === null ? null : halt + TIMING.rollbackMs;
  const result = outcome(params);
  const nodes = schedule(params).map(({ wave, applyAt }, index): NodeState => {
    const reached = applyAt <= now && (halt === null || applyAt < halt);
    let status: NodeStatus = reached ? result : "old";
    if (status === "failed" && rollbackAt !== null && now >= rollbackAt) status = "rolledBack";
    return { index, wave, applyAt, status };
  });
  return {
    now,
    nodes,
    phase: phaseAt(params, now, halt, rollbackAt),
    failed: nodes.filter((node) => node.status === "failed").length,
    updated: nodes.filter((node) => node.status === "new").length,
    rejected: nodes.filter((node) => node.status === "rejected").length,
  };
}

function phaseAt(
  params: SimulationParams,
  now: number,
  halt: number | null,
  rollbackAt: number | null,
): Phase {
  if (now < TIMING.pushAtMs) return { kind: "idle" };
  if (halt !== null && rollbackAt !== null && now >= halt)
    return now < rollbackAt ? { kind: "halted" } : { kind: "rolledBack" };
  let wave = 0;
  while (wave + 1 < params.waves.length && waveStart(params, wave + 1) <= now) wave += 1;
  const size = params.waves[wave] ?? 0;
  if (now < waveStart(params, wave) + size * TIMING.perNodeMs)
    return { kind: "pushing", wave, size };
  return wave + 1 < params.waves.length ? { kind: "baking", wave } : { kind: "done" };
}

/** Servers failed at each `stepMs` from 0 up to `untilMs`, for the chart. */
export function failedSeries(params: SimulationParams, untilMs: number, stepMs = 100): number[] {
  return Array.from(
    { length: Math.floor(untilMs / stepMs) + 1 },
    (_, step) => stateAt(params, step * stepMs).failed,
  );
}

/** Most servers failed at once during the run. */
export function maxFailed(params: SimulationParams, untilMs: number): number {
  return Math.max(...failedSeries(params, untilMs, 20));
}

export const FLEET = 12;
export const WAVES = [1, 3, 8] as const;
export const BAKE_MS = 1400;

export const GLOBAL: SimulationParams = {
  nodes: FLEET,
  waves: [FLEET],
  bakeMs: BAKE_MS,
  validate: false,
  autoHalt: false,
  change: "runtime-bad",
};

export const STAGED: SimulationParams = { ...GLOBAL, waves: WAVES, autoHalt: true };

export const THUMBNAIL_SCENARIO = {
  periodMs: 5000,
  /** Reduced motion: both fleets after the push, the staged one already rolled back. */
  stillAtMs: 3200,
  fleets: [GLOBAL, STAGED],
} as const;
