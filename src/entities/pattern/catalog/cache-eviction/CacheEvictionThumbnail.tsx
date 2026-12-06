import { COPY } from "@/entities/pattern/catalog/cache-eviction/copy";
import {
  barsShown,
  EVICTION_RUNS,
  THUMBNAIL_SCENARIO,
  type EvictionRun,
} from "@/entities/pattern/catalog/cache-eviction/simulation";
import {
  barHeight,
  barX,
  isAfterScan,
  slotWidth,
} from "@/entities/pattern/catalog/cache-eviction/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const X0 = 32;
const X1 = 170;
const ROW_H = 34;
const ROWS = [
  { run: EVICTION_RUNS.scanLru, base: 50, label: "lru" },
  { run: EVICTION_RUNS.scanLfu, base: 100, label: "lfu" },
] as const;

function Bars({ run, base, shown }: { run: EvictionRun; base: number; shown: number }) {
  const slot = slotWidth(run, X0, X1);
  const scanX = run.scanBefore === undefined ? undefined : barX(run, run.scanBefore, X0, X1) - slot;
  return (
    <g>
      {scanX !== undefined && run.scanBefore !== undefined && shown > run.scanBefore ? (
        <rect x={scanX} y={base - ROW_H} width={slot} height={ROW_H} fill={STATE.block.soft} />
      ) : null}
      {run.windows.slice(0, shown).map((window, index) => {
        const h = barHeight(window.ratio, ROW_H);
        const before = run.windows[index - 1];
        const isDrop =
          isAfterScan(run, index) && before !== undefined && window.ratio < before.ratio - 0.05;
        return (
          <rect
            key={index}
            x={barX(run, index, X0, X1) + slot * 0.14}
            y={base - h}
            width={slot * 0.72}
            height={h}
            fill={isDrop ? STATE.fail.strong : "#c9ccd1"}
          />
        );
      })}
      <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
    </g>
  );
}

/**
 * The card loop: hit ratio per 5000 reads under allkeys-lru (top) and allkeys-lfu (bottom).
 * A one-time scan passes between bars 12 and 13; the LRU row drops right after it.
 */
export function CacheEvictionThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROWS.map((row) => (
            <g key={row.label}>
              <Label x={4} y={row.base - ROW_H / 2} anchor="start" size={8} mono weight={700}>
                {copy.thumb[row.label]}
              </Label>
              <Bars
                run={row.run}
                base={row.base}
                shown={barsShown(row.run.windows.length, elapsed, THUMBNAIL_SCENARIO.playMs)}
              />
            </g>
          ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
