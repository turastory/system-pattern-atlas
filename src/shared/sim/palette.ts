/*
 * Colours for the simulation stage and catalog thumbnails, as CSS variables of the stage
 * tokens in global.css (`stage-*`, `state-*`, `role-*`) with their light values as fallbacks.
 * Only `stage` (the surface) changes in dark mode; everything drawn on it stays light.
 *
 * Two rules decide every colour on a stage:
 * - Strong colour means state, and only state: `fail` (failure), `block` (OPEN, rejection,
 *   amplification), `probe` (HALF_OPEN, trial calls). Healthy traffic is ink or grey.
 * - Node fills are very light role pastels so the parts read apart at thumbnail size. A state
 *   tone on a node always replaces its role fill and outline.
 */

/** Neutral ink and greys of the stage (the `stage-*` tokens in global.css, with fallbacks). */
export const INK = "var(--color-stage-ink, #1d1f23)";
export const MUTED = "var(--color-stage-muted, #6b7079)";
export const FAINT = "var(--color-stage-faint, #a3a8b0)";
/** Idle wires and empty slots. */
export const WIRE = "var(--color-stage-wire, #b4b8bf)";
export const GRID = "var(--color-stage-grid, #d9dad6)";
export const PAPER = "var(--color-stage-node, #ffffff)";

/** State tones: strong colour for marks, `soft` for fills, `ink` for text on the stage. */
export type StateTone = "fail" | "block" | "probe";

export const STATE: Record<StateTone, { strong: string; soft: string; ink: string }> = {
  fail: {
    strong: "var(--color-state-fail, #e5484d)",
    soft: "var(--color-state-fail-soft, #feebec)",
    ink: "var(--color-state-fail-ink, #b4232a)",
  },
  block: {
    strong: "var(--color-state-block, #e79c13)",
    soft: "var(--color-state-block-soft, #ffefcf)",
    ink: "var(--color-state-block-ink, #9a5b00)",
  },
  probe: {
    strong: "var(--color-state-probe, #3e63dd)",
    soft: "var(--color-state-probe-soft, #e8eeff)",
    ink: "var(--color-state-probe-ink, #2c4bb5)",
  },
};

/**
 * Every mark on the stage takes one tone: `idle` (nothing happening, grey), `on` (healthy
 * activity, ink) or a state tone.
 */
export type Tone = "idle" | "on" | StateTone;

/** Stroke or fill colour of a mark in `tone`. */
export function toneColor(tone: Tone): string {
  if (tone === "idle") return WIRE;
  if (tone === "on") return INK;
  return STATE[tone].strong;
}

/** Text colour for a value in `tone`: ink when healthy, the state's text colour otherwise. */
export function toneInk(tone: Tone): string {
  if (tone === "idle") return FAINT;
  if (tone === "on") return INK;
  return STATE[tone].ink;
}

/** What a node is. One very light pastel each, kept the same on every entry. */
export type Role = "client" | "gate" | "service" | "store" | "queue" | "cache" | "worker";

export const ROLE_FILL: Record<Role, string> = {
  client: "var(--color-role-client, #edf3fc)",
  gate: "var(--color-role-gate, #f7f0e6)",
  service: "var(--color-role-service, #eaf6ee)",
  store: "var(--color-role-store, #f2eefb)",
  // No token yet: very light teal, yellow and grey from the default palette.
  queue: "#eefaf8",
  cache: "#fdfbe8",
  worker: "#f3f4f6",
};
