import type { LockScene, LockWrite } from "@/entities/pattern/catalog/fencing-token/simulation";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** x of run time `at` on a timeline from `x0` to `x1`, clamped to the drawn window. */
export function timeX(scene: LockScene, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / scene.endMs)) * (x1 - x0);
}

/**
 * Tone of a write once it reached the store: a refused write is amber (the store stopped it),
 * a late write that overwrote a newer holder is red, any other applied write is ink.
 */
export function writeTone(write: LockWrite, overwrote: boolean): "on" | "fail" | "block" {
  if (!write.applied) return "block";
  return overwrote ? "fail" : "on";
}

/** Whether `write` landed after the other client's applied write, replacing it. */
export function overwrites(scene: LockScene, client: 0 | 1): boolean {
  const mine = scene.clients[client].write;
  const other = scene.clients[client === 0 ? 1 : 0].write;
  return mine.applied && other.applied && mine.at > other.at;
}

/** Seconds shown at the end of the time axis, one decimal. */
export function spanLabel(scene: LockScene): string {
  return (scene.endMs / 1000).toFixed(1);
}
