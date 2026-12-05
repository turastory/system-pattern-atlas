import { COPY } from "@/entities/pattern/catalog/tail-latency-amplification/copy";
import {
  FANOUT_RUN,
  percent,
} from "@/entities/pattern/catalog/tail-latency-amplification/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 230;
const BAR = { x: 52, w: 128, h: 14 } as const;
const FIRST_Y = 52;
const ROW_GAP = 26;
const GROW_MS = 500;
const PLAY_MS = GROW_MS * FANOUT_RUN.rows.length;
const HOLD_MS = 3000;

/**
 * The recorded run: for each fan-out size, the share of 1,000 user requests that waited on a
 * slow leaf (bar), the share 1 - (1 - p)^n predicts with the observed leaf rate (tick), and the
 * request p50 and p99. Rows grow one after another; amber once p50 itself is slow.
 */
export function RunScene() {
  const copy = COPY[useLocale()].run;
  const time = useLoopTime(PLAY_MS + HOLD_MS, PLAY_MS);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.header}
      </Label>
      <Label x={BAR.x} y={32} anchor="start" size={9.5}>
        {copy.share}
      </Label>
      <Label x={WIDTH - 8} y={32} anchor="end" size={9.5}>
        {copy.percentiles}
      </Label>
      {FANOUT_RUN.rows.map((row, index) => {
        const grown = Math.min(1, Math.max(0, (time - index * GROW_MS) / GROW_MS));
        const y = FIRST_Y + index * ROW_GAP;
        const slowMedian = row.p50Ms > FANOUT_RUN.slowMs / 2;
        const color = slowMedian ? STATE.block : null;
        return (
          <g key={row.n}>
            <Label x={8} y={y} anchor="start" size={10} weight={700} mono tone="on">
              {`n=${row.n}`}
            </Label>
            <rect x={BAR.x} y={y - BAR.h / 2} width={BAR.w} height={BAR.h} rx={2} fill={GRID} />
            <rect
              x={BAR.x}
              y={y - BAR.h / 2}
              width={BAR.w * row.slowShare * grown}
              height={BAR.h}
              rx={2}
              fill={color ? color.strong : INK}
            />
            <rect
              x={BAR.x + BAR.w * row.formulaShare - 0.8}
              y={y - BAR.h / 2 - 3}
              width={1.6}
              height={BAR.h + 6}
              fill={INK}
            />
            {grown >= 1 ? (
              <>
                <Label x={BAR.x + BAR.w + 6} y={y} anchor="start" size={9.5} mono tone="on">
                  {`${percent(row.slowShare)}%`}
                </Label>
                <Label
                  x={WIDTH - 8}
                  y={y}
                  anchor="end"
                  size={9.5}
                  mono
                  tone={slowMedian ? "block" : "on"}
                >
                  {`${row.p50Ms} / ${row.p99Ms}`}
                </Label>
              </>
            ) : null}
          </g>
        );
      })}
      {time >= PLAY_MS ? (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={11} weight={700} tone="block">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
