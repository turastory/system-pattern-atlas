import { toneColor, type Tone } from "@/shared/sim/palette";
import { timeX, type TimeScale } from "@/shared/sim/timeline";

/**
 * A stretch of a TimeScale shaded from y1 to y2 behind timeline rows, e.g. an outage that every
 * row lived through. Clamped to the axis; nothing is drawn when it lies outside it.
 */
export function TimeBand({
  scale,
  from,
  to,
  y1,
  y2,
  tone = "fail",
  opacity = 0.1,
}: {
  readonly scale: TimeScale;
  readonly from: number;
  readonly to: number;
  readonly y1: number;
  readonly y2: number;
  readonly tone?: Tone;
  readonly opacity?: number;
}) {
  if (to <= 0 || from >= scale.maxMs || to <= from) return null;
  const x1 = timeX(scale, from);
  const x2 = timeX(scale, to);
  return (
    <rect
      x={x1}
      y={y1}
      width={Math.max(0.5, x2 - x1)}
      height={y2 - y1}
      fill={toneColor(tone)}
      opacity={opacity}
    />
  );
}
