import { PAPER, STATE, WIRE, type Tone } from "@/shared/sim/palette";

/** Fill of an accepted call: the neutral grey that TimeBins and Legend use for `on`. */
const ACCEPTED = "#c9ccd1";

/**
 * The fleet as a grid of cells, one per host, centred in the box (x, y, w, h): an outlined empty
 * cell until the host calls, grey once the service took the call, red when it answered 503.
 */
export function HostGrid({
  x,
  y,
  w,
  h,
  cols,
  rows,
  tones,
  gap = 2,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly cols: number;
  readonly rows: number;
  readonly tones: readonly Tone[];
  readonly gap?: number;
}) {
  const pitch = Math.min(w / cols, h / rows);
  const cell = Math.max(1, pitch - gap);
  const left = x + (w - pitch * cols) / 2 + gap / 2;
  const top = y + (h - pitch * rows) / 2 + gap / 2;
  return (
    <g data-hosts={tones.length}>
      {tones.map((tone, index) => {
        const sent = tone !== "idle";
        return (
          <rect
            key={index}
            x={left + (index % cols) * pitch}
            y={top + Math.floor(index / cols) * pitch}
            width={cell}
            height={cell}
            rx={Math.min(2, cell / 4)}
            fill={!sent ? PAPER : tone === "fail" ? STATE.fail.strong : ACCEPTED}
            stroke={sent ? "none" : WIRE}
            strokeWidth={sent ? 0 : Math.min(1, cell / 8)}
            data-tone={tone}
          />
        );
      })}
    </g>
  );
}
