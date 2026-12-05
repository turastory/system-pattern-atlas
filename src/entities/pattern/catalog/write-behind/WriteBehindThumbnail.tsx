import { COPY } from "@/entities/pattern/catalog/write-behind/copy";
import {
  BEHIND_RUNS,
  THUMBNAIL_END_MS,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
  type LaneId,
} from "@/entities/pattern/catalog/write-behind/simulation";
import { queuePath, tickColor, timeX } from "@/entities/pattern/catalog/write-behind/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCENE = BEHIND_RUNS[THUMBNAIL_SCENE];
const LANES: readonly LaneId[] = ["app", "queue", "pg"];
const LANE_Y: Record<LaneId, number> = { app: 28, queue: 66, pg: 92 };
const X0 = 40;
const X1 = 170;

/**
 * The card loop: the recorded buffer run up to its third flush. Writes are acknowledged at
 * once, the queue of writes the database lacks grows, and each flush empties it.
 */
export function WriteBehindThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = Math.min(1, elapsed / THUMBNAIL_SCENARIO.playMs) * THUMBNAIL_END_MS;
  const x = (at: number) => timeX(THUMBNAIL_END_MS, at, X0, X1);
  const flushes = SCENE.flushes.filter((flush) => flush.at <= THUMBNAIL_END_MS);
  const rows = flushes[0]?.rows ?? 0;

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {LANES.map((lane) => (
            <TxLane
              key={lane}
              x={4}
              y={LANE_Y[lane]}
              w={166}
              label={copy.lane[lane]}
              role={lane === "app" ? "client" : lane === "queue" ? "queue" : "store"}
              chipWidth={30}
              fontSize={7}
            />
          ))}
          <path
            d={queuePath(SCENE.queue, Math.min(now, THUMBNAIL_END_MS), x, LANE_Y.queue, 0.6)}
            fill={STATE.probe.soft}
            stroke={STATE.probe.strong}
            strokeWidth={0.7}
          />
          {SCENE.acks.map((ack) =>
            ack.at <= now ? (
              <line
                key={ack.version}
                x1={x(ack.at)}
                x2={x(ack.at)}
                y1={LANE_Y.app - 4}
                y2={LANE_Y.app + 4}
                stroke={tickColor("on")}
                strokeWidth={0.7}
              />
            ) : null,
          )}
          {flushes.map((flush) =>
            flush.at <= now ? (
              <line
                key={flush.at}
                x1={x(flush.at)}
                x2={x(flush.at)}
                y1={LANE_Y.pg - 6}
                y2={LANE_Y.pg + 6}
                stroke={tickColor("probe")}
                strokeWidth={1.8}
              />
            ) : null,
          )}
          {now >= THUMBNAIL_END_MS ? (
            <Label x={X1} y={9} anchor="end" size={8} weight={700} tone="probe">
              {copy.thumb.flushed(rows)}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
