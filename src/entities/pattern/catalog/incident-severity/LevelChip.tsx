import { STATE, toneInk, WIRE, type Tone } from "@/shared/sim/palette";

/** A severity level as a small rounded badge, coloured by what the level sets off. */
export function LevelChip({
  x,
  y,
  text,
  tone,
  w = 40,
  h = 16,
  size = 9,
}: {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly tone: Tone;
  readonly w?: number;
  readonly h?: number;
  readonly size?: number;
}) {
  const state = tone === "fail" || tone === "block" || tone === "probe" ? STATE[tone] : null;
  return (
    <g>
      <rect
        x={x - w / 2}
        y={y - h / 2}
        width={w}
        height={h}
        rx={h / 2}
        fill={state ? state.soft : "#ffffff"}
        stroke={state ? state.strong : WIRE}
        strokeWidth={1}
      />
      {text ? (
        <text
          x={x}
          y={y}
          fontSize={size}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={state ? state.ink : toneInk("on")}
          className="font-mono tabular-nums"
        >
          {text}
        </text>
      ) : null}
    </g>
  );
}
