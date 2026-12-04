import { COPY } from "@/entities/pattern/catalog/non-repeatable-read/copy";
import {
  findRun,
  stepView,
  THUMBNAIL_KEY,
  THUMBNAIL_SCENARIO,
  thumbnailCursor,
  tickAt,
  type Session,
} from "@/entities/pattern/catalog/non-repeatable-read/simulation";
import { stepTone } from "@/entities/pattern/catalog/non-repeatable-read/stage";
import { VERIFIED } from "@/entities/pattern/catalog/non-repeatable-read/verifiedRuns";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { INK, PAPER, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = findRun(VERIFIED, THUMBNAIL_KEY);
const LANE_Y: Record<Session, number> = { T1: 20, T2: 47 };
const stepX = (n: number) => 36 + (n - 1) * 21.5;

/**
 * The card loop: the recorded PostgreSQL READ COMMITTED run, through the same model as the
 * story scenes. T1 reads 100, T2 sets the price to 120 and commits, and T1's second read in the
 * same transaction returns 120. Left box: the committed price; right box: T2's uncommitted write.
 */
export function NonRepeatableReadThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const cursor = thumbnailCursor(time);
  const tick = tickAt(RUN, cursor);
  const lastRead = tick.reads.at(-1);
  const boxes = [
    { x: 10, value: tick.committed, pending: false },
    { x: 54, value: tick.uncommitted, pending: true },
  ];

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {(["T1", "T2"] as const).map((session) => (
            <TxLane
              key={session}
              x={4}
              y={LANE_Y[session]}
              w={168}
              label={session}
              chipWidth={19}
              fontSize={7.5}
            />
          ))}
          {RUN.steps.map((step, index) => (
            <StepBadge
              key={index}
              x={stepX(index + 1)}
              y={LANE_Y[step.session as Session]}
              n={index + 1}
              r={index + 1 === cursor ? 7.5 : 6}
              tone={stepTone(stepView(step, index, cursor))}
            />
          ))}
          {boxes.map((box) => (
            <g key={box.x}>
              <rect
                x={box.x}
                y={74}
                width={38}
                height={24}
                rx={3}
                fill={box.value === null ? "none" : PAPER}
                stroke={box.value === null ? WIRE : INK}
                strokeDasharray={box.pending ? "3 2" : undefined}
              />
              {box.value === null ? null : (
                <text
                  x={box.x + 19}
                  y={86.5}
                  fontSize={11}
                  fontWeight={700}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={INK}
                  className="font-mono"
                >
                  {box.value}
                </text>
              )}
            </g>
          ))}
          {lastRead ? (
            <ValueLabel
              x={136}
              y={92}
              size={20}
              captionSize={8}
              caption={copy.thumb.caption}
              value={lastRead.value ?? ""}
              tone={lastRead.changed ? "fail" : "on"}
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
