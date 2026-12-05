import type { QueuePoint } from "@/entities/pattern/catalog/write-behind/simulation";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

export { secondsLabel, tickColor, timeX } from "@/entities/pattern/catalog/write-through/stage";

/**
 * A closed step path of the queue line up to run time `now`: x from `x`, height `scale` per
 * pending write above `baseY`.
 */
export function queuePath(
  points: readonly QueuePoint[],
  now: number,
  x: (at: number) => number,
  baseY: number,
  scale: number,
): string {
  const shown = points.filter((point) => point.at <= now);
  if (shown.length === 0) return "";
  let d = `M${x(shown[0]!.at)} ${baseY}`;
  for (const [index, point] of shown.entries()) {
    const next = shown[index + 1]?.at ?? now;
    const y = baseY - point.pending * scale;
    d += `V${y}H${x(next)}`;
  }
  return `${d}V${baseY}Z`;
}
