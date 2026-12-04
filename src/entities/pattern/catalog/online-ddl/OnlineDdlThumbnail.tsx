import { COPY } from "@/entities/pattern/catalog/online-ddl/copy";
import {
  rowsOf,
  runTimeAt,
  THUMBNAIL_KEYS,
  THUMBNAIL_SCENARIO,
  thumbnailRunMs,
} from "@/entities/pattern/catalog/online-ddl/simulation";
import { formatMs, rowSpans, updateDoneMs } from "@/entities/pattern/catalog/online-ddl/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCALE: TimeScale = { x: 8, w: 120, maxMs: 6400 };
const GROUP_Y = [30, 80];

/**
 * The card loop: the same index added with ALGORITHM=COPY and with ALGORITHM=INPLACE, each with
 * an UPDATE from another session. Under COPY the UPDATE waits for the whole copy; under INPLACE
 * it finishes at once.
 */
export function OnlineDdlThumbnail() {
  const copy = COPY[useLocale()];
  const loop = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const t = runTimeAt(loop, thumbnailRunMs(), THUMBNAIL_SCENARIO.playMs);
  const names = [copy.short.copy, copy.short.inplace];

  return (
    <ThumbStage>
      <Diagram width={176} height={112} title={copy.title}>
        {THUMBNAIL_KEYS.map((params, index) => {
          const [ddl, dml] = rowsOf(params);
          const y = GROUP_Y[index] ?? 0;
          const done = updateDoneMs(params, t);
          return (
            <g key={params.scenario}>
              <Label x={8} y={y - 14} anchor="start" size={9} weight={700} mono tone="on">
                {names[index]}
              </Label>
              <TimeRow scale={SCALE} y={y} h={7} spans={rowSpans(ddl, t)} />
              <TimeRow scale={SCALE} y={y + 11} h={7} spans={rowSpans(dml, t)} />
              {done !== null ? (
                <Label
                  x={168}
                  y={y + 11}
                  anchor="end"
                  size={9}
                  weight={700}
                  mono
                  tone={done > 500 ? "block" : "on"}
                >
                  {formatMs(done)}
                </Label>
              ) : null}
            </g>
          );
        })}
      </Diagram>
    </ThumbStage>
  );
}
