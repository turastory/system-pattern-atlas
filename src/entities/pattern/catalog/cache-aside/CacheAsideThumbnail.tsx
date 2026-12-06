import { COPY } from "@/entities/pattern/catalog/cache-aside/copy";
import {
  CACHE_RUNS,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/cache-aside/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = CACHE_RUNS[THUMBNAIL_SCENE];
const X0 = 12;
const X1 = 164;
const BASE = 96;
const TOP = 26;

/**
 * The card loop: the recorded fill run. Bars of the hit ratio per 50 reads grow as the cache
 * fills, and the last bar's ratio is written above it.
 */
export function CacheAsideThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  if (RUN.kind !== "bars") return null;
  const progress = Math.min(1, elapsed / THUMBNAIL_SCENARIO.playMs);
  const shown = Math.max(1, Math.ceil(progress * RUN.ratios.length));
  const slot = (X1 - X0) / RUN.ratios.length;
  const height = (ratio: number) => ratio * (BASE - TOP);
  const last = RUN.ratios[shown - 1] ?? 0;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Label x={X0} y={10} anchor="start" size={8} weight={650}>
            {copy.thumb.hitRatio}
          </Label>
          <Label x={X1} y={10} anchor="end" size={9} mono weight={700} tone="probe">
            {`${Math.round(last * 100)}%`}
          </Label>
          {RUN.ratios.slice(0, shown).map((ratio, index) => (
            <rect
              key={index}
              x={X0 + index * slot + 1.5}
              y={BASE - height(ratio)}
              width={slot - 3}
              height={height(ratio)}
              fill={STATE.probe.soft}
              stroke={STATE.probe.strong}
              strokeWidth={0.8}
            />
          ))}
          <line x1={X0} x2={X1} y1={BASE} y2={BASE} stroke={WIRE} strokeWidth={1} />
          <line x1={X0} x2={X1} y1={TOP} y2={TOP} stroke={WIRE} strokeDasharray="2 3" />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
