/**
 * The snowflake-server scenes replay the site snippet's fleet model (snippets/snowflake-server/
 * fleet.ts, the same as the Go model the recorded runs used): 8 constructed servers, 12 keys each,
 * 48 changes. A cell is grey while a key matches the declared state and coloured once it drifts.
 *
 * Thumbnail scenario (the first two runs, swept over the 48 events):
 * - Two rows of 8 servers share the same stream of changes.
 * - Top: changes typed in by hand; coloured cells pile up until every server is different.
 * - Bottom: immutable servers replaced from one definition; every cell stays grey.
 */
import { BASE, bits, type Report, run, type Strategy } from "@/snippets/snowflake-server/fleet";

const cache = new Map<Strategy, Report>();

/** Replays a recorded run with the TypeScript snippet. */
export function replay(strategy: Strategy): Report {
  let report = cache.get(strategy);
  if (!report) {
    report = run(BASE, strategy);
    cache.set(strategy, report);
  }
  return report;
}

export type SceneId = "hand" | "rebuild" | "sync" | "phoenix" | "immutable";

/** The run each scene draws. */
export const SCENE_RUN: Record<SceneId, Strategy> = {
  hand: "hand",
  rebuild: "hand",
  sync: "sync",
  phoenix: "phoenix",
  immutable: "immutable",
};

/** Whether server `s` is rebuilt from the definition at the end of event `t` (0-based). */
export function isRebuiltAt(strategy: Strategy, t: number, s: number): boolean {
  if (strategy === "immutable") return true;
  return strategy === "phoenix" && (t + 1 + 2 * s) % BASE.rebuildEvery === 0;
}

/** Whether the recipe is re-applied at the end of event `t`. */
export function isSyncedAt(strategy: Strategy, t: number): boolean {
  return (strategy === "sync" || strategy === "phoenix") && (t + 1) % BASE.syncEvery === 0;
}

/** The hand-run server whose replacement would differ from it on the most keys. */
export function worstServer(): { server: number; differs: number; unrecorded: number } {
  const { differs, unrecorded } = replay("hand").rebuild;
  const server = differs.indexOf(Math.max(...differs));
  return { server, differs: differs[server]!, unrecorded: unrecorded[server]! };
}

/** Keys that differ from the declared state on one server after event t. */
export const driftedKeys = (strategy: Strategy, t: number, server: number): number =>
  bits(replay(strategy).frames[t]!.masks[server]!);

/** Scene loop: the events sweep over `playMs`, then the end holds. */
export const SCENE_TIMING = { playMs: 6_000, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_000,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end frame. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};

/** Event shown at `elapsed` ms of a loop that sweeps `events` events over `playMs`. */
export function eventAt(elapsed: number, playMs: number, events = BASE.events): number {
  return Math.min(events, Math.floor((Math.max(0, elapsed) / playMs) * (events + 1)));
}
