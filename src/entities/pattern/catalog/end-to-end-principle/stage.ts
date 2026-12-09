import { FAINT, STATE } from "@/shared/sim/palette";

/** Blue for a clean packet and passing checks, amber for a changed packet, red for a failed check. */
export const CLEAN_COLOR = STATE.probe.strong;
export const CHANGED_COLOR = STATE.block.strong;
export const FAIL_COLOR = STATE.fail.strong;
export const NEUTRAL_COLOR = FAINT;

/** Host and gateway names on the path, left to right. */
export const NODE_COUNT = 5;
/** Index of the gateway that swaps a byte pair in the scenes and the thumbnail. */
export const SWAP_AT = 2;

/**
 * The thumbnail's fixed timeline as fractions of its play time: the first copy travels and is
 * changed at SWAP_AT, B rejects it, the second copy travels clean and B accepts it.
 */
export const THUMB_TIMELINE = {
  firstTravel: [0, 0.4],
  reject: [0.4, 0.52],
  secondTravel: [0.52, 0.92],
} as const;

/** Where a packet is along the path, 0 at A and 1 at B, for progress p inside [start, end]. */
export const along = (p: number, [start, end]: readonly [number, number]): number =>
  Math.max(0, Math.min(1, (p - start) / (end - start)));

export const twoDecimals = (value: number): string => value.toFixed(2);
