import type { Point } from "@/shared/sim/geometry";

/*
 * Drawing helpers shared by the chapter scenes and the card thumbnail: both place a cluster's
 * nodes on a ring and colour the ones that heard a message.
 */

/** Node `index` of `n` on a ring around `center`, starting at the top, clockwise. */
export function ringPoint(center: Point, radius: number, index: number, n: number): Point {
  const angle = -Math.PI / 2 + (index / n) * Math.PI * 2;
  return [center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)];
}

/** The ring index of a recorded node name ("n007" is 7). */
export const nodeIndex = (name: string): number => Number(name.slice(1));

/** Nodes that heard the message by `now`, by ring index. */
export function heardBy(
  receipts: readonly { readonly node: string; readonly ms: number }[],
  now: number,
): Set<number> {
  return new Set(receipts.filter((item) => item.ms <= now).map((item) => nodeIndex(item.node)));
}

/** Recorded ms as seconds: "0.38s" below 1 s, "6.0s" above. */
export const seconds = (ms: number): string =>
  ms < 1_000 ? `${(ms / 1000).toFixed(2)}s` : `${(ms / 1000).toFixed(1)}s`;
