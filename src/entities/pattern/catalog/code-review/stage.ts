/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: each owner team keeps one
 * pastel role fill, and pieces of a scene appear one at a time over the loop.
 */
import { ROLE_FILL } from "@/shared/sim/palette";

const TEAM_ROLE = {
  "@shop/api": "service",
  "@shop/payments": "gate",
  "@shop/dba": "store",
  "@shop/web": "client",
  "@shop/docs": "cache",
  "@shop/leads": "worker",
} as const;

/** Fill for an owner team; unknown owners get the neutral worker fill. */
export function teamFill(owner: string): string {
  const role = (TEAM_ROLE as Record<string, keyof typeof ROLE_FILL>)[owner] ?? "worker";
  return ROLE_FILL[role];
}

/** Share of the loop by which every piece has appeared. */
export const ALL_SHOWN_AT = 0.7;

/** How many of `count` pieces are visible at `share` (0 to 1) of the loop; the first at once. */
export function shownCount(count: number, share: number): number {
  return Math.min(count, Math.floor((share / ALL_SHOWN_AT) * count) + 1);
}

/** Left edges of boxes of `widths` laid out from `x` with `gap` between them. */
export function rowLayout(widths: readonly number[], x: number, gap: number): number[] {
  return widths.map((_, i) => x + widths.slice(0, i).reduce((sum, w) => sum + w + gap, 0));
}
