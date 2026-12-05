import { COPY } from "@/entities/pattern/catalog/leader-election/copy";
import {
  runTimeAt,
  SCENES,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/leader-election/simulation";
import { bandColors, isStrip, timeX } from "@/entities/pattern/catalog/leader-election/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { INK, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCENE = SCENES[THUMBNAIL_SCENE];
const LANE_Y = [28, 58, 88] as const;
const X0 = 34;
const X1 = 170;

/**
 * The card loop: the recorded etcd run with a 5 s lease. c1 leads and works, is killed, nobody
 * leads while its lease runs out, then c2 is elected and the work goes on there.
 */
export function LeaderElectionThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = runTimeAt(SCENE, elapsed, THUMBNAIL_SCENARIO.playMs);
  const x = (at: number) => timeX(SCENE, at, X0, X1);
  const laneY = new Map(SCENE.lanes.map((lane, index) => [lane.id, LANE_Y[index]!]));
  const gap = SCENE.gap!;
  const inGap = now >= gap.from && now < gap.to;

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
                key={`${band.lane}-${band.from}`}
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
                key={`${band.lane}-${band.from}`}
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
              chipWidth={26}
              fontSize={7}
            />
          ))}
          {SCENE.ticks.map((tick) =>
            now >= tick.at ? (
              <line
                key={`${tick.lane}-${tick.at}`}
                x1={x(tick.at)}
                x2={x(tick.at)}
                y1={laneY.get(tick.lane)! - 4}
                y2={laneY.get(tick.lane)! + 4}
                stroke={INK}
                strokeWidth={0.8}
              />
            ) : null,
          )}
          {now >= gap.from ? (
            <line
              x1={x(gap.from)}
              x2={Math.max(x(gap.from) + 1, x(Math.min(now, gap.to)))}
              y1={104}
              y2={104}
              stroke={toneColor("fail")}
              strokeWidth={1.6}
            />
          ) : null}
          {inGap ? (
            <Label x={170} y={10} anchor="end" size={8.5} weight={700} tone="fail">
              {copy.thumb.gap}
            </Label>
          ) : (
            <Label x={170} y={10} anchor="end" size={8.5} weight={700} tone="probe">
              {copy.thumb.leader}
              {": "}
              {SCENE.bands.findLast((band) => band.kind === "leader" && now >= band.from)?.lane ??
                ""}
            </Label>
          )}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
