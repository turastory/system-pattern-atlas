import type { Tone } from "@/shared/sim/palette";
import type { Page } from "@/snippets/on-call/oncall";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** Hours from UTC of the site whose clock the grid uses (Seoul). */
export const GRID_UTC_OFFSET = 9;

/** Where a page sits on the month grid: day column and hour row in Seoul time. */
export function cellOf(page: Page): { day: number; hour: number } {
  const local = page.atMin + GRID_UTC_OFFSET * 60;
  return { day: Math.floor(local / (24 * 60)), hour: Math.floor(local / 60) % 24 };
}

/**
 * The colour of a page: red when it woke the person on call at night, blue when the other site
 * took it in its daytime, ink (the palette's healthy tone) for a daytime page at the grid's own
 * site.
 */
export function toneOf(page: Page): Tone {
  if (page.night) return "fail";
  return page.site === "seoul" ? "on" : "probe";
}

/** Most pages one grid cell (a day and an hour) gets in any run; the scene draws a tick for each. */
export const PAGES_PER_CELL = 10;

/** Rows of the Seoul night (22:00 to 07:00) as [from, to) hour ranges on the grid. */
export const NIGHT_ROWS = [
  [0, 7],
  [22, 24],
] as const;
