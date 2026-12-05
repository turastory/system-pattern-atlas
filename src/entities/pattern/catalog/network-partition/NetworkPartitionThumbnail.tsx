import { COPY } from "@/entities/pattern/catalog/network-partition/copy";
import {
  phaseAt,
  runTimeAt,
  SCENES,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/network-partition/simulation";
import { bandTone, timeX } from "@/entities/pattern/catalog/network-partition/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCENE = SCENES[THUMBNAIL_SCENE];
const LANE_Y: Record<string, number> = { old: 38, majority: 82 };
const X0 = 42;
const X1 = 170;

/**
 * The card loop: the recorded "full" run. The leader e2 is cut off; e1 becomes leader on the
 * majority side while the put sent through e2 waits and ends in a timeout.
 */
export function NetworkPartitionThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = runTimeAt(SCENE, elapsed, THUMBNAIL_SCENARIO.playMs);
  const x = (at: number) => timeX(SCENE, at, X0, X1);
  const minority = SCENE.ops[0]!;
  const minorityPhase = phaseAt(minority, now);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {SCENE.bands.map((band) => {
            if (now < band.from) return null;
            const y = LANE_Y[band.lane]!;
            const tone = bandTone(band.kind);
            const from = x(band.from);
            const to = Math.max(from + 1, x(Math.min(now, band.to)));
            return band.kind === "leader" ? (
              <rect
                key={`${band.lane}-${band.from}`}
                x={from}
                y={y + 8}
                width={to - from}
                height={4}
                fill={STATE[tone].soft}
                stroke={STATE[tone].strong}
                strokeWidth={0.7}
              />
            ) : (
              <rect
                key={`${band.lane}-${band.from}`}
                x={from}
                y={y - 8}
                width={to - from}
                height={16}
                fill={STATE[tone].soft}
                stroke={STATE[tone].strong}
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
          {SCENE.ops.map((op) => {
            const phase = phaseAt(op, now);
            if (phase === "pending") return null;
            const y = LANE_Y[op.lane]!;
            const from = x(op.from);
            const to = Math.max(from + 2, x(Math.min(now, op.to)));
            const tone = phase === "done" ? op.tone : "on";
            return (
              <rect
                key={op.id}
                x={from}
                y={y - 4}
                width={to - from}
                height={8}
                rx={2}
                fill={tone === "fail" ? STATE.fail.soft : "white"}
                stroke={toneColor(tone)}
                strokeWidth={1.1}
              />
            );
          })}
          {SCENE.bands
            .filter((band) => band.kind === "leader" && now >= band.from && now <= band.to)
            .map((band) => (
              <Label
                key={`leader-${band.lane}`}
                x={x(band.from) + 2}
                y={LANE_Y[band.lane]! + 20}
                anchor="start"
                size={7.5}
                weight={650}
                tone="probe"
              >
                {copy.thumb.leader}
              </Label>
            ))}
          {minorityPhase === "done" ? (
            <Label x={170} y={LANE_Y.old! - 17} anchor="end" size={8.5} weight={700} tone="fail">
              {copy.thumb.timeout}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
