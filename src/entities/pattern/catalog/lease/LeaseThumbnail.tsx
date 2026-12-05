import { COPY } from "@/entities/pattern/catalog/lease/copy";
import {
  runTimeAt,
  SCENES,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/lease/simulation";
import { bandColors, isStrip, timeX } from "@/entities/pattern/catalog/lease/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCENE = SCENES[THUMBNAIL_SCENE];
const LANE_Y = [30, 60, 90] as const;
const X0 = 36;
const X1 = 170;

/**
 * The card loop: holder A's renewals stop getting through; it counts from its last send minus a
 * margin and steps down just before the lease expires and B takes the lock.
 */
export function LeaseThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = runTimeAt(SCENE, elapsed, THUMBNAIL_SCENARIO.playMs);
  const x = (at: number) => timeX(SCENE, at, X0, X1);
  const laneY = new Map(SCENE.lanes.map((lane, index) => [lane.id, LANE_Y[index]!]));
  const stopped = SCENE.flags.find((flag) => flag.id === "stopped")!.at;

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {SCENE.bands.map((band) => {
            if (now < band.from) return null;
            const y = laneY.get(band.lane)!;
            const colors = bandColors(band.kind);
            const from = x(band.from);
            const to = Math.max(from + 1, x(Math.min(now, band.to)));
            return isStrip(band.kind) ? (
              <rect
                key={`${band.lane}-${band.kind}-${band.from}`}
                x={from}
                y={y + 7}
                width={to - from}
                height={4}
                fill={colors.soft}
                stroke={colors.strong}
                strokeWidth={0.7}
              />
            ) : (
              <rect
                key={`${band.lane}-${band.kind}-${band.from}`}
                x={from}
                y={y - 7}
                width={to - from}
                height={14}
                fill={colors.soft}
                stroke={colors.strong}
                strokeWidth={0.7}
                strokeDasharray="3 2"
                opacity={0.7}
              />
            );
          })}
          {SCENE.lanes.map((lane) => (
            <TxLane
              key={lane.id}
              x={4}
              y={laneY.get(lane.id)!}
              w={166}
              label={lane.label}
              chipWidth={28}
              fontSize={7}
            />
          ))}
          {SCENE.ops.map((op) =>
            now >= op.from ? (
              <line
                key={`${op.lane}-${op.from}`}
                x1={x(op.from)}
                x2={x(Math.min(now, op.to))}
                y1={laneY.get(op.lane)!}
                y2={laneY.get(op.lane)!}
                stroke={toneColor("on")}
                strokeWidth={1.8}
              />
            ) : null,
          )}
          <Label
            x={170}
            y={10}
            anchor="end"
            size={8.5}
            weight={700}
            tone={now >= stopped ? "block" : "probe"}
          >
            {"A: "}
            {now >= stopped ? copy.thumb.stopped : copy.thumb.holder}
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
