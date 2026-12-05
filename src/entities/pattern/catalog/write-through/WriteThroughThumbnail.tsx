import { COPY } from "@/entities/pattern/catalog/write-through/copy";
import {
  THUMBNAIL_END_MS,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
  WRITE_RUNS,
  type LaneId,
} from "@/entities/pattern/catalog/write-through/simulation";
import { tickColor, timeX } from "@/entities/pattern/catalog/write-through/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCENE = WRITE_RUNS[THUMBNAIL_SCENE];
const LANES: readonly LaneId[] = ["app", "pg", "redis"];
const LANE_Y: Record<LaneId, number> = { app: 32, pg: 60, redis: 88 };
const X0 = 40;
const X1 = 170;

/**
 * The card loop: the first 20 writes of the recorded sync run. Each write lands in PostgreSQL
 * and then in Redis, and every read after it returns the value just written.
 */
export function WriteThroughThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = Math.min(1, elapsed / THUMBNAIL_SCENARIO.playMs) * THUMBNAIL_END_MS;
  const x = (at: number) => timeX(THUMBNAIL_END_MS, at, X0, X1);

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
              role={lane === "app" ? "client" : lane === "pg" ? "store" : "cache"}
              chipWidth={30}
              fontSize={7}
            />
          ))}
          {SCENE.ticks.map((tick, index) =>
            tick.at <= now && tick.at <= THUMBNAIL_END_MS ? (
              <line
                key={index}
                x1={x(tick.at)}
                x2={x(tick.at)}
                y1={LANE_Y[tick.lane] - 5}
                y2={LANE_Y[tick.lane] + 5}
                stroke={tickColor(tick.tone)}
                strokeWidth={1.2}
              />
            ) : null,
          )}
          {now >= THUMBNAIL_END_MS ? (
            <Label x={X1} y={10} anchor="end" size={8} weight={700} tone="probe">
              {copy.thumb.fresh}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
