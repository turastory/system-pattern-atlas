/**
 * Feature flags as recorded runs (research/verify/feature-flag, copied to recordedRuns.ts). Local
 * runs on one machine in Docker: a Go service that evaluates the flag checkout-v2 with the page's
 * Client (snippets/feature-flag/flags.go), a Go flag service, and flagd v0.19.0 with the page's
 * flags.flagd.json. Timed runs send one request every 20 ms for 3 s; an operator acts mid-run.
 * - release: percent 0, set to 100 at 1.5 s. kill: a broken new path, enabled=0 at 1.5 s.
 * - random / sticky: percent 20, 200 users x 5 rounds, a coin flip per request or the user hash
 *   (sticky restarts the service process before round 3).
 * - remote / local: one remote evaluation per request, or the Client in memory; the flag service
 *   is killed mid-run. (ramp and flagd: summary rows, text only.)
 *
 * Thumbnail scenario (the random run beside the sticky run, the first 40 users):
 * - Each column is a user, each row one of five requests; blue means the new feature.
 * - Rows fill in one request at a time on both sides.
 * - On the left the blue cells scatter; on the right they form whole columns.
 */
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/feature-flag/recordedRuns";

export type SceneId = "release" | "kill" | "random" | "sticky" | "remote" | "local";
export type TimedSceneId = Exclude<SceneId, "random" | "sticky">;
export type GridSceneId = Extract<SceneId, "random" | "sticky">;

export const RUN = {
  release: "ff/release",
  kill: "ff/kill",
  random: "ff/random",
  sticky: "ff/sticky",
  ramp: "ff/ramp",
  remote: "ff/remote",
  local: "ff/local",
  flagd: "ff/flagd",
} as const;

export function runRows(run: string): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === run);
}

/** The first row of `run` with this metric and node. */
export function recorded(run: string, metric: string, node: string): RecordedRow {
  const found = runRows(run).find((row) => row.metric === metric && row.node === node);
  if (!found) throw new Error(`no recorded row ${run} ${metric} ${node}`);
  return found;
}

const field = (note: string, name: string) => new RegExp(`${name}=(\\S*)`).exec(note)?.[1] ?? "";

export type Variant = "old" | "new";

export interface FlagRequest {
  readonly sent: number;
  readonly latency: number;
  readonly status: number;
  readonly user: string;
  readonly variant: Variant;
  /** Time the flag evaluation took inside the service, in microseconds. */
  readonly evalUs: number;
  readonly boot: string;
}

/** Client requests of a timed run, in send order. */
export function flagRequests(run: string): readonly FlagRequest[] {
  return runRows(run)
    .filter((row) => row.node === "client" && row.metric === "request")
    .map((row) => ({
      sent: row.tMs,
      latency: Number(row.value),
      status: Number(field(row.note, "status")),
      user: field(row.note, "user"),
      variant: field(row.note, "variant") === "new" ? "new" : "old",
      evalUs: Number(field(row.note, "eval_us")),
      boot: field(row.note, "boot"),
    }));
}

/** When the operator acted in a timed run (ms from the case start), and what it did. */
export function operatorAction(run: string): { readonly at: number; readonly label: string } {
  const row = recorded(run, "action", "operator");
  return { at: row.tMs, label: row.value };
}

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

const userNumber = (note: string) => Number(note.split("user-")[1]);

/** Each user's five answers in order, "N" for new and "o" for old, user-0 first. */
export function userGrid(run: string): readonly string[] {
  return runRows(run)
    .filter((row) => row.node === "client" && row.metric === "user")
    .sort((a, b) => userNumber(a.note) - userNumber(b.note))
    .map((row) => row.value);
}

/** Users who saw both the old and the new feature. */
export function usersWithBoth(grid: readonly string[]): number {
  return grid.filter((answers) => answers.includes("N") && answers.includes("o")).length;
}

export interface RampStep {
  readonly percent: number;
  readonly on: number;
  readonly lost: number;
}

export function rampSteps(): readonly RampStep[] {
  return runRows(RUN.ramp)
    .filter((row) => row.metric === "share")
    .map((row) => ({
      percent: Number(field(row.note, "percent")),
      on: Number(row.value),
      lost: Number(field(row.note, "lost_from_previous")),
    }));
}

export interface TimedScene {
  readonly id: TimedSceneId;
  readonly run: string;
  readonly requests: readonly FlagRequest[];
  readonly action: { readonly at: number; readonly label: string };
  /** The time axis ends here: past the last answer. */
  readonly endMs: number;
}

function timedScene(id: TimedSceneId): TimedScene {
  const run = RUN[id];
  const requests = flagRequests(run);
  const last = Math.max(...requests.map((request) => request.sent + request.latency));
  return { id, run, requests, action: operatorAction(run), endMs: Math.ceil(last / 100) * 100 };
}

export const TIMED: Record<TimedSceneId, TimedScene> = {
  release: timedScene("release"),
  kill: timedScene("kill"),
  remote: timedScene("remote"),
  local: timedScene("local"),
};

export const GRID: Record<GridSceneId, readonly string[]> = {
  random: userGrid(RUN.random),
  sticky: userGrid(RUN.sticky),
};

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;

export function runTimeAt(endMs: number, elapsed: number, playMs: number = SCENE_TIMING.playMs) {
  return Math.min(1, elapsed / playMs) * endMs;
}

/** Rows of a grid scene shown at `elapsed`: one round at a time over `playMs`. */
export function roundsShown(elapsed: number, playMs: number = SCENE_TIMING.playMs): number {
  return Math.min(5, Math.floor((elapsed / playMs) * 5) + 1);
}

export const THUMBNAIL_SCENARIO = {
  playMs: 3_200,
  holdMs: 2_400,
  /** Users drawn on the card, from user-0. */
  users: 40,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: every round shown. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};

/** Distinct users answered by the new path among requests sent in [from, to). */
export function usersOnNew(requests: readonly FlagRequest[], from: number, to: number): number {
  return new Set(
    requests
      .filter((r) => r.sent >= from && r.sent < to && r.variant === "new" && r.status < 500)
      .map((r) => r.user),
  ).size;
}

/** Requests sent in [from, to) that matched `test`. */
export function countSent(
  requests: readonly FlagRequest[],
  from: number,
  to: number,
  test: (request: FlagRequest) => boolean,
): number {
  return requests.filter((r) => r.sent >= from && r.sent < to && test(r)).length;
}
