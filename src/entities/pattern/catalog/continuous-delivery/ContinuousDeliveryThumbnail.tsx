import { COPY } from "@/entities/pattern/catalog/continuous-delivery/copy";
import {
  FAILED,
  IDLE,
  PASSED,
  THUMB_RUNS,
  WAITING,
} from "@/entities/pattern/catalog/continuous-delivery/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, PAPER, ROLE_FILL, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";
import { STAGES } from "@/snippets/continuous-delivery/delivery";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const SLOT_MS = 650;
const PLAY_MS = SLOT_MS * THUMB_RUNS.length;
const PERIOD_MS = PLAY_MS + 1_600;
const STILL_AT_MS = PLAY_MS + 100;

const BOX_W = 25;
const BOX_GAP = 3;
const BOX_X0 = (176 - (STAGES.length * BOX_W + (STAGES.length - 1) * BOX_GAP)) / 2;
const BOX_Y = 50;
const BOX_H = 18;
const CHIP_W = 15;
const CHIP_GAP = 2;
const CHIP_X0 = (176 - (10 * CHIP_W + 9 * CHIP_GAP)) / 2;

const boxX = (index: number) => BOX_X0 + index * (BOX_W + BOX_GAP);

/**
 * The card loop: changes c1..c10 pass build, tests, stage, smoke and prod one after another. c7
 * stops red at the integration test, its revert passes, and c8..c10 follow.
 */
export function ContinuousDeliveryThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const slot = Math.min(THUMB_RUNS.length, Math.floor(elapsed / SLOT_MS));
  const within = (elapsed % SLOT_MS) / SLOT_MS;
  const done = THUMB_RUNS.slice(0, slot);
  const current = slot < THUMB_RUNS.length ? THUMB_RUNS[slot]! : null;
  const failIndex = current?.failAt ? STAGES.indexOf(current.failAt) : -1;
  // Token position in stage units: it walks all six boxes, or stops at the failing one.
  const reach = failIndex >= 0 ? failIndex : STAGES.length - 1;
  const pos = Math.min(reach, within * (STAGES.length - 0.4));
  const isStopped = failIndex >= 0 && pos >= failIndex;
  const deployed = done.filter((run) => run.failAt === null && run.label.startsWith("c")).length;
  const chipFill = (change: string) => {
    const run = done.find((r) => r.label === change);
    if (!run) return PAPER;
    return run.failAt === null ? PASSED : FAILED;
  };
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {Array.from({ length: 10 }, (_, index) => {
            const change = `c${index + 1}`;
            const fill = chipFill(change);
            const x = CHIP_X0 + index * (CHIP_W + CHIP_GAP);
            return (
              <g key={change}>
                <rect
                  x={x}
                  y={14}
                  width={CHIP_W}
                  height={12}
                  rx={2}
                  fill={fill}
                  stroke={fill === PAPER ? IDLE : "none"}
                  strokeWidth={0.6}
                />
                <Label x={x + CHIP_W / 2} y={20} size={6} mono>
                  <tspan fill={fill === PAPER ? undefined : PAPER}>{change}</tspan>
                </Label>
              </g>
            );
          })}
          <line
            x1={boxX(0)}
            x2={boxX(STAGES.length - 1) + BOX_W}
            y1={BOX_Y + BOX_H / 2}
            y2={BOX_Y + BOX_H / 2}
            stroke={WIRE}
            strokeWidth={0.8}
          />
          {STAGES.map((stage, index) => (
            <g key={stage}>
              <rect
                x={boxX(index)}
                y={BOX_Y}
                width={BOX_W}
                height={BOX_H}
                rx={2.5}
                fill={ROLE_FILL.service}
                stroke={isStopped && index === failIndex ? FAILED : INK}
                strokeWidth={isStopped && index === failIndex ? 1.4 : 0.7}
              />
              <Label x={boxX(index) + BOX_W / 2} y={BOX_Y + BOX_H + 9} size={6} mono>
                {copy.thumbStage[index]}
              </Label>
            </g>
          ))}
          {current ? (
            <circle
              cx={boxX(0) + BOX_W / 2 + pos * (BOX_W + BOX_GAP)}
              cy={BOX_Y + BOX_H / 2}
              r={4}
              fill={isStopped ? FAILED : current.label.startsWith("revert") ? WAITING : PASSED}
            />
          ) : null}
          <Label x={88} y={100} size={8} mono weight={700} tone="probe">
            {copy.thumbDeployed(deployed)}
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
