import { INK, ROLE_FILL, toneColor, type Tone } from "@/shared/sim/palette";

/** A test as a small square: grey when idle, a state tone when it failed or could not run. */
export function TestCell({
  x,
  y,
  w,
  h,
  tone,
  dashed = false,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly tone?: Tone;
  readonly dashed?: boolean;
}) {
  const state = tone === "fail" || tone === "block" || tone === "probe";
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={Math.min(2, w / 4)}
      fill={state ? toneColor(tone) : ROLE_FILL.service}
      fillOpacity={state ? 0.75 : 1}
      stroke={state ? toneColor(tone) : INK}
      strokeWidth={0.8}
      strokeDasharray={dashed ? "2 2" : undefined}
    />
  );
}
