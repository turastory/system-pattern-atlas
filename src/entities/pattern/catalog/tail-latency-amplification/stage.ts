import type {
  Call,
  UserRequest,
} from "@/entities/pattern/catalog/tail-latency-amplification/simulation";
import { FAINT, GRID, toneColor, type Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** How long a finished run stays on screen before the loop starts over, in ms. */
export const HOLD_MS = 1500;

export type LeafState = "waiting" | "late" | "answered" | "skipped" | "standIn" | "hedging";

/**
 * A leaf call `elapsed` ms into its request: still waiting, waiting on a slow answer ("late"),
 * answered, not waited for, answered by the replica of a leaf on probation ("standIn"), or
 * covered by a hedged copy from `hedgeAfterMs` on ("hedging").
 */
export function leafState(
  call: Call,
  request: UserRequest,
  elapsed: number,
  hedgeAfterMs: number | null,
): LeafState {
  if (call.skipped && elapsed >= request.latencyMs) return "skipped";
  if (call.source === "replica") return "standIn";
  if (call.source === "hedge" && hedgeAfterMs !== null && elapsed >= hedgeAfterMs) return "hedging";
  if (elapsed >= call.latencyMs) return "answered";
  return call.isSlow || call.hedged ? "late" : "waiting";
}

/** Fill of a leaf dot in each state. */
export function leafFill(state: LeafState): string {
  switch (state) {
    case "waiting":
      return GRID;
    case "late":
      return toneColor("block");
    case "answered":
      return toneColor("on");
    case "skipped":
      return FAINT;
    case "standIn":
      return toneColor("fail");
    case "hedging":
      return toneColor("probe");
  }
}

/** Grid position of leaf `index` among `leaves`, in `columns` columns of `pitch` units. */
export function leafPosition(index: number, leaves: number, columns: number, pitch: number) {
  const cols = Math.min(columns, leaves);
  const rows = Math.ceil(leaves / cols);
  return {
    x: (index % cols) * pitch - ((cols - 1) * pitch) / 2,
    y: Math.floor(index / cols) * pitch - ((rows - 1) * pitch) / 2,
  };
}

/** A finished request's bar: amber when it waited on a slow call. */
export function barTone(isSlow: boolean): Tone {
  return isSlow ? "block" : "on";
}
