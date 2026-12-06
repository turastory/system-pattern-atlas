import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/coordinated-omission/copy";
import {
  MODEL,
  row,
  rowsEndMs,
  rowStats,
  type RowKind,
} from "@/entities/pattern/catalog/coordinated-omission/simulation";
import {
  barHeight,
  barTone,
  HOLD_MS,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/coordinated-omission/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 230;
const MAX_MS = 320;

/** Baselines of one or two rows. */
function strips(count: number): Strip[] {
  const base = count === 1 ? [168] : [104, 190];
  const h = count === 1 ? 118 : 56;
  return base.map((y) => ({
    x: 14,
    w: 324,
    base: y,
    h,
    maxMs: MAX_MS,
    durationMs: MODEL.durationMs,
  }));
}

/**
 * One fixed run of the model per row, looping: a bar for every latency the generator records,
 * standing at the time the request was sent or due, appearing once the answer arrives. The pause
 * is shaded on every row; bars the correction adds appear in blue after the run.
 */
export function RowsScene({ rows: kinds }: { readonly rows: readonly RowKind[] }) {
  const copy = COPY[useLocale()];
  const rows = useMemo(() => kinds.map((kind) => row(kind)), [kinds]);
  const end = rowsEndMs(rows);
  const correctionAt = MODEL.durationMs + 300;
  const time = useLoopTime(Math.max(end, correctionAt) + HOLD_MS, Math.max(end, correctionAt));
  const layout = strips(rows.length);
  const stall = MODEL.stalls[0];
  const isPaused = stall !== undefined && time >= stall.fromMs && time < stall.toMs;
  const hasStall = kinds.some((kind) => kind !== "steady");
  const isCorrecting = kinds.includes("corrected") && time >= MODEL.durationMs;
  const ended = time >= Math.max(end, correctionAt);
  const known = (index: number) => rowStats(rows[index]!, time);
  const caption = isCorrecting ? copy.correcting : isPaused ? copy.paused : copy.sending;
  const slowOf = (index: number) => known(index)?.slow ?? 0;
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {rows.map((item, index) => {
        const strip = layout[index]!;
        const stats = known(index);
        const top = strip.base - strip.h;
        return (
          <g key={item.kind}>
            <Label x={strip.x} y={top - 10} anchor="start" size={10} weight={700} tone="on">
              {copy.rows[item.kind]}
            </Label>
            {stats ? (
              <Label
                x={strip.x + strip.w}
                y={top - 10}
                anchor="end"
                size={9.5}
                mono
                tone={stats.p99Ms > 50 ? "block" : "on"}
              >
                {copy.summary(stats.count, stats.p99Ms)}
              </Label>
            ) : null}
            {hasStall && stall && time >= stall.fromMs ? (
              <rect
                x={stripX(strip, stall.fromMs)}
                y={top}
                width={stripX(strip, stall.toMs) - stripX(strip, stall.fromMs)}
                height={strip.h}
                fill={STATE.fail.soft}
              />
            ) : null}
            <path d={`M${strip.x} ${strip.base + 0.5}H${strip.x + strip.w}`} stroke={GRID} />
            {item.bars
              .filter((bar) => bar.doneMs <= time)
              .map((bar, barIndex) => {
                const h = barHeight(strip, bar.latencyMs);
                return (
                  <rect
                    key={barIndex}
                    x={stripX(strip, bar.atMs)}
                    y={strip.base - h}
                    width={0.7}
                    height={h}
                    fill={toneColor(barTone(bar))}
                  />
                );
              })}
          </g>
        );
      })}
      {ended ? (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={11.5} weight={700} tone="on">
          {rows.length === 1 ? copy.outcome(slowOf(0)) : copy.compare(slowOf(0), slowOf(1))}
        </Label>
      ) : (
        <Label
          x={WIDTH - 8}
          y={HEIGHT - 9}
          anchor="end"
          size={11}
          tone={isCorrecting ? "probe" : isPaused ? "fail" : "on"}
        >
          {caption}
        </Label>
      )}
    </Diagram>
  );
}
