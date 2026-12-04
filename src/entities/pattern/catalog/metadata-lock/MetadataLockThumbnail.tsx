import { COPY } from "@/entities/pattern/catalog/metadata-lock/copy";
import {
  runEnd,
  runTimeAt,
  sessionsOf,
  THUMBNAIL_KEY,
  THUMBNAIL_SCENARIO,
  waitingAt,
} from "@/entities/pattern/catalog/metadata-lock/simulation";
import { rowMarks, rowSpans } from "@/entities/pattern/catalog/metadata-lock/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCALE: TimeScale = { x: 18, w: 150, maxMs: 3100 };
const ROW_Y = [40, 58, 76, 94];

/**
 * The card loop: the recorded MySQL queue. A holds the table open, B's ALTER waits for it, C and
 * D wait behind B, and all three finish once A commits.
 */
export function MetadataLockThumbnail() {
  const copy = COPY[useLocale()];
  const loop = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const runMs = runEnd(THUMBNAIL_KEY);
  const t = runTimeAt(loop, runMs, THUMBNAIL_SCENARIO.playMs);
  const sessions = sessionsOf(THUMBNAIL_KEY);
  const waiting = waitingAt(THUMBNAIL_KEY, t).length;

  return (
    <ThumbStage>
      <Diagram width={176} height={112} title={copy.title}>
        <Label
          x={168}
          y={16}
          anchor="end"
          size={11}
          weight={700}
          tone={waiting > 0 ? "block" : "idle"}
        >
          {copy.waitingNow(waiting)}
        </Label>
        {sessions.map((session, index) => {
          const y = ROW_Y[index] ?? 0;
          return (
            <g key={session.name}>
              <Label x={8} y={y} size={9} weight={700} mono tone="on">
                {session.name}
              </Label>
              <TimeRow
                scale={SCALE}
                y={y}
                h={8}
                spans={rowSpans(session, t)}
                marks={rowMarks(session, t)}
              />
            </g>
          );
        })}
      </Diagram>
    </ThumbStage>
  );
}
