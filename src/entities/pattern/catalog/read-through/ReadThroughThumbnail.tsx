import { timeX } from "@/entities/pattern/catalog/cache-aside/stage";
import { COPY } from "@/entities/pattern/catalog/read-through/copy";
import {
  READ_THROUGH_RUNS,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/read-through/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = READ_THROUGH_RUNS[THUMBNAIL_SCENE];
const X0 = 10;
const X1 = 166;
const TOP = 22;
const BOTTOM = 104;

/**
 * The card loop: the recorded coalesce run. 50 gets of a cold key arrive at once; one row is the
 * database query and the other 49 wait on it as dashed lines, while the query counter stays at 1.
 */
export function ReadThroughThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  if (RUN.kind !== "burst") return null;
  const now = Math.min(1, elapsed / THUMBNAIL_SCENARIO.playMs) * RUN.endMs;
  const x = (at: number) => timeX(RUN.endMs, at, X0, X1);
  const step = (BOTTOM - TOP) / RUN.rows.length;
  const started = RUN.rows.filter((row) => row.kind === "load" && row.from <= now).length;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Label x={X0} y={10} anchor="start" size={8} weight={650}>
            {copy.thumb.gets}
          </Label>
          <Label x={X1} y={10} anchor="end" size={9} mono weight={700} tone="block">
            {copy.thumb.queries(started)}
          </Label>
          {RUN.rows.map((row, index) => {
            if (now < row.from) return null;
            const y = TOP + index * step + step / 2;
            const to = x(Math.min(row.to, now));
            return row.kind === "load" ? (
              <rect
                key={index}
                x={x(row.from)}
                y={y - 1.2}
                width={Math.max(1, to - x(row.from))}
                height={2.4}
                fill={STATE.block.strong}
              />
            ) : (
              <line
                key={index}
                x1={x(row.from)}
                x2={Math.max(x(row.from) + 1, to)}
                y1={y}
                y2={y}
                stroke={FAINT}
                strokeWidth={0.8}
                strokeDasharray="2 1.5"
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
