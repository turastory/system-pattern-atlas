import { FAINT, MUTED, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * THUMB_QUERY instead of the recorded runs so the catalog does not load them; stage.test.ts checks
 * it against recordedRuns.ts (sl/query).
 */

/** sl/query: the true answer, grep over printf lines and jq over JSON lines. */
export const THUMB_QUERY = {
  truth: 49,
  grep: { found: 29, misses: 22, falseMatches: 2 },
  jq: { found: 49, misses: 0, falseMatches: 0 },
} as const;

/** Card loop: bars fill over `fillMs`, misses and false matches show, then the end holds. */
export const THUMB_TIMING = { fillMs: 3_200, periodMs: 6_400, stillAtMs: 5_000 } as const;

/** A correct match is blue, a false match red, a missed one amber. */
export const MATCHED = STATE.probe.strong;
export const FALSE = STATE.fail.strong;
export const MISSED = STATE.block.strong;
export const IDLE = FAINT;
export const TEXT = MUTED;

/** "2026-12-06T10:09:10.001Z GET ..." becomes "10:09:10 GET ...": the scenes print the time only. */
export function shortTime(line: string): string {
  return line.replace(/^(?:\d+:)?\d{4}-\d{2}-\d{2}T(\d{2}:\d{2}:\d{2})(?:\.\d+)?Z/, "$1");
}

/** `text` cut to `max` characters, ending in "…" when cut. */
export function fit(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** Share of `value` in `total`, clamped to [0, 1]. */
export function share(value: number, total: number): number {
  return total <= 0 ? 0 : Math.min(1, Math.max(0, value / total));
}
