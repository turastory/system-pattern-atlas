import { COPY } from "@/entities/pattern/catalog/gap-lock/copy";
import { stepView } from "@/entities/pattern/catalog/gap-lock/replay";
import {
  runFor,
  THUMBNAIL_KEY,
  THUMBNAIL_SCENARIO,
  thumbnailCursor,
} from "@/entities/pattern/catalog/gap-lock/simulation";
import { axisPath, indexRowsAt, stepTone } from "@/entities/pattern/catalog/gap-lock/stage";
import { VERIFIED } from "@/entities/pattern/catalog/gap-lock/verifiedRuns";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, StepBadge, TxLane } from "@/shared/sim/diagram";
import { INK, PAPER, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = runFor(VERIFIED, THUMBNAIL_KEY);
const LANE_Y: Record<string, number> = { T1: 16, T2: 40 };
const stepX = (n: number) => 32 + (n - 1) * 19;
const AXIS_Y = 84;
const BOX = 16;
const SUP = { x: 148, w: 24 };
/** Rooms 5 to 37 across the row, as on the detail stage. */
const keyX = (room: number) => 14 + ((room - 5) / 32) * (SUP.x - BOX - 14 - 2);

/**
 * The card loop: the recorded MySQL 8.4 InnoDB REPEATABLE READ run, through the same stage
 * helpers as the detail simulation. T1's FOR UPDATE on the missing room 25 locks the gap
 * (20, 30); T2's rooms 15 and 35 go in at once, and room 25 waits until T1 commits.
 */
export function GapLockThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const cursor = thumbnailCursor(time);
  const row = indexRowsAt(RUN, cursor)[0];
  const entries = row?.entries ?? [];
  const gapLock = row?.locks.find((lock) => !lock.insertIntention && lock.gapBefore !== null);
  const waiting = row?.locks.find((lock) => lock.waiting && lock.insertKey !== null);
  const before = gapLock?.gapBefore ?? null;
  const prev = before === null ? undefined : entries[before - 1];
  const next = before === null ? undefined : entries[before];
  const band =
    prev && next ? { from: keyX(prev.key) + BOX / 2 + 2, to: keyX(next.key) - BOX / 2 - 2 } : null;

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {(["T1", "T2"] as const).map((session) => (
            <TxLane
              key={session}
              x={4}
              y={LANE_Y[session] ?? 0}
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
              y={LANE_Y[step.session] ?? 0}
              n={index + 1}
              r={index + 1 === cursor ? 7.5 : 6}
              tone={stepTone(stepView(step, index, cursor))}
            />
          ))}

          <path
            d={axisPath(
              4,
              SUP.x,
              AXIS_Y,
              [
                ...entries.map((entry) => keyX(entry.key)),
                ...(waiting?.insertKey != null ? [keyX(waiting.insertKey)] : []),
              ],
              BOX,
            )}
            stroke={WIRE}
            strokeWidth={1.2}
          />
          {band ? (
            <>
              <rect
                x={band.from}
                y={AXIS_Y - BOX / 2}
                width={band.to - band.from}
                height={BOX}
                rx={3}
                fill={STATE.block.soft}
                stroke={STATE.block.strong}
                strokeWidth={1}
              />
              <text
                x={(band.from + band.to) / 2}
                y={AXIS_Y - BOX / 2 - 7}
                fontSize={7}
                fontWeight={700}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={STATE.block.ink}
                className="font-mono"
              >
                {copy.thumb.gap}
              </text>
            </>
          ) : null}
          {entries.map((entry) => (
            <g key={entry.id}>
              <rect
                x={keyX(entry.key) - BOX / 2}
                y={AXIS_Y - BOX / 2}
                width={BOX}
                height={BOX}
                rx={3}
                fill={PAPER}
                stroke={INK}
                strokeWidth={1}
                strokeDasharray={entry.writer ? "3 2" : undefined}
              />
              <text
                x={keyX(entry.key)}
                y={AXIS_Y + 0.5}
                fontSize={8}
                fontWeight={700}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={INK}
                className="font-mono"
              >
                {entry.key}
              </text>
            </g>
          ))}
          {waiting?.insertKey != null ? (
            <g>
              <rect
                x={keyX(waiting.insertKey) - BOX / 2}
                y={AXIS_Y - BOX / 2}
                width={BOX}
                height={BOX}
                rx={3}
                fill={PAPER}
                stroke={STATE.block.strong}
                strokeWidth={1.3}
                strokeDasharray="3 2"
              />
              <text
                x={keyX(waiting.insertKey)}
                y={AXIS_Y + 0.5}
                fontSize={8}
                fontWeight={700}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={STATE.block.ink}
                className="font-mono"
              >
                {waiting.insertKey}
              </text>
              <text
                x={keyX(waiting.insertKey)}
                y={AXIS_Y + BOX / 2 + 8}
                fontSize={7}
                fontWeight={700}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={STATE.block.ink}
                className="font-mono"
              >
                {copy.waiting}
              </text>
            </g>
          ) : null}
          <rect
            x={SUP.x}
            y={AXIS_Y - BOX / 2}
            width={SUP.w}
            height={BOX}
            rx={3}
            fill={PAPER}
            stroke={WIRE}
            strokeWidth={1}
            strokeDasharray="2 2"
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
