import { COPY } from "@/entities/pattern/catalog/split-brain/copy";
import {
  runTimeAt,
  SCENES,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/split-brain/simulation";
import { bandColors, timeX } from "@/entities/pattern/catalog/split-brain/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCENE = SCENES[THUMBNAIL_SCENE];
const LANE_Y: Record<string, number> = { old: 38, new: 82 };
const X0 = 42;
const X1 = 170;

/**
 * The card loop: the recorded Redis run without min-replicas-to-write. The master r1 is cut off
 * with its client; the Sentinels promote r3 and both masters take writes.
 */
export function SplitBrainThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = runTimeAt(SCENE, elapsed, THUMBNAIL_SCENARIO.playMs);
  const x = (at: number) => timeX(SCENE, at, X0, X1);
  const masters = SCENE.bands.filter((band) => band.kind === "master");
  const bothMasters = masters.every((band) => now >= band.from && now <= band.to);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {SCENE.bands.map((band) => {
            if (now < band.from) return null;
            const y = LANE_Y[band.lane]!;
            const colors = bandColors(band.kind);
            const from = x(band.from);
            const to = Math.max(from + 1, x(Math.min(now, band.to)));
            return band.kind === "master" ? (
              <rect
                key={`${band.lane}-${band.from}`}
                x={from}
                y={y + 8}
                width={to - from}
                height={4}
                fill={colors.soft}
                stroke={colors.strong}
                strokeWidth={0.7}
              />
            ) : (
              <rect
                key={`${band.lane}-${band.from}`}
                x={from}
                y={y - 8}
                width={to - from}
                height={16}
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
              y={LANE_Y[lane.id]!}
              w={166}
              label={lane.label}
              chipWidth={34}
              fontSize={7}
            />
          ))}
          {SCENE.ticks.map((tick) =>
            now >= tick.at ? (
              <line
                key={`${tick.lane}-${tick.at}`}
                x1={x(tick.at)}
                x2={x(tick.at)}
                y1={LANE_Y[tick.lane]! - 4}
                y2={LANE_Y[tick.lane]! + 4}
                stroke={toneColor(tick.tone)}
                strokeWidth={0.8}
              />
            ) : null,
          )}
          {masters
            .filter((band) => now >= band.from)
            .map((band) => (
              <Label
                key={`master-${band.lane}`}
                x={x(band.from) + 2}
                y={LANE_Y[band.lane]! + 20}
                anchor="start"
                size={7.5}
                weight={650}
                tone="probe"
              >
                {copy.thumb.master}
              </Label>
            ))}
          {bothMasters ? (
            <Label x={170} y={LANE_Y.old! - 17} anchor="end" size={8.5} weight={700} tone="fail">
              {copy.thumb.two}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
