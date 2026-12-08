import { Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, type Tone } from "@/shared/sim/palette";

/** A version chip; `tone` colours it, `strong` marks the version that was installed. */
export function Chip({
  x,
  y,
  w,
  h = 24,
  text,
  tone,
  strong = false,
  size = 10,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h?: number;
  readonly text: string;
  readonly tone?: Tone;
  readonly strong?: boolean;
  readonly size?: number;
}) {
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={4}
        fill={tone ? toneColor(tone) : ROLE_FILL.store}
        fillOpacity={tone ? (strong ? 0.32 : 0.14) : 1}
        stroke={tone ? toneColor(tone) : INK}
        strokeWidth={strong ? 2 : 1}
      />
      <Label x={x + w / 2} y={y + h / 2} size={size} mono weight={strong ? 700 : 500} tone="on">
        {text}
      </Label>
    </g>
  );
}
