/*
 * Timing shared by the chapter scenes and the card thumbnail: one frame of the run at a time,
 * then a hold on the last frame.
 */

/** A run plays in about this long, whatever its number of frames. */
const PLAY_TARGET_MS = 6_400;
const MAX_STEP_MS = 900;
export const HOLD_MS = 1_800;

/** Scene ms per frame: at most 900 ms. */
export const stepMsOf = (frames: number): number => Math.min(MAX_STEP_MS, PLAY_TARGET_MS / frames);

/** Scene ms until the last frame has had its step. */
export const playMsOf = (frames: number): number => frames * stepMsOf(frames);

/** Index of the frame shown at `ms`, and how far that frame's step has gone (0 to 1). */
export function frameAt(
  frames: number,
  ms: number,
): { readonly index: number; readonly t: number } {
  const step = stepMsOf(frames);
  if (ms >= playMsOf(frames)) return { index: frames - 1, t: 1 };
  const index = Math.floor(ms / step);
  return { index, t: (ms - index * step) / step };
}
