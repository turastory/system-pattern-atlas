import { COPY } from "@/entities/pattern/catalog/pessimistic-locking/copy";
import {
  findRun,
  THUMBNAIL_KEY,
  THUMBNAIL_SCENARIO,
  thumbnailClock,
  type Session,
} from "@/entities/pattern/catalog/pessimistic-locking/simulation";
import {
  playback,
  stepTone,
  storeAt,
  viewAt,
  waitSpans,
} from "@/entities/pattern/catalog/pessimistic-locking/stage";
import { VERIFIED } from "@/entities/pattern/catalog/pessimistic-locking/verifiedRuns";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { INK, PAPER } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = findRun(VERIFIED, THUMBNAIL_KEY);
const PLAY = playback(RUN);
const LANE_Y: Record<Session, number> = { T1: 18, T2: 46 };
const X0 = 34;
const X1 = 166;
const FIRST = PLAY.issueAt[0] ?? 0;
const stageX = (stageMs: number) => X0 + ((stageMs - FIRST) / (PLAY.endMs - FIRST)) * (X1 - X0);
const clockX = (clock: number) => stageX(PLAY.stageAt(clock));

/**
 * The card loop: the recorded PostgreSQL 17 READ COMMITTED run. T1 locks account 1 with FOR
 * UPDATE; T2's FOR UPDATE waits about 1.9 s for T1's commit, then reads 70 and writes 40. Badges
 * sit where the detail simulation puts them; the clock runs at the recorded speed.
 */
export function PessimisticLockingThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const clock = thumbnailClock(time);
  const row = storeAt(RUN, clock).rows[0];
  const span = waitSpans(RUN, clock)[0];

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
          {span ? (
            <Lane
              points={[
                [clockX(span.from) + 7, LANE_Y.T2],
                [Math.max(clockX(span.from) + 7, clockX(span.to)), LANE_Y.T2],
              ]}
              tone="block"
              weight={3}
              dashed={span.open}
              arrow={false}
            />
          ) : null}
          {RUN.steps.map((step, index) => (
            <StepBadge
              key={index}
              x={stageX(PLAY.issueAt[index] ?? 0)}
              y={LANE_Y[step.session as Session]}
              n={index + 1}
              r={6}
              tone={stepTone(viewAt(RUN, index, clock))}
            />
          ))}
          <Node
            x={44}
            y={86}
            w={72}
            h={36}
            radius={6}
            role="store"
            tone={row?.waiters.length ? "block" : undefined}
          />
          <text
            x={44}
            y={row?.pending ? 79 : 86.5}
            fontSize={14}
            fontWeight={700}
            textAnchor="middle"
            dominantBaseline="middle"
            fill={INK}
            className="font-mono tabular-nums"
          >
            {row?.committed}
          </text>
          {row?.pending ? (
            <g>
              <rect
                x={24}
                y={90.5}
                width={40}
                height={11}
                rx={2}
                fill={PAPER}
                stroke={INK}
                strokeWidth={0.8}
                strokeDasharray="2 1.5"
              />
              <text
                x={44}
                y={96.3}
                fontSize={7}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={INK}
                className="font-mono"
              >
                {`${row.pending.session} → ${row.pending.value}`}
              </text>
            </g>
          ) : null}
          <ValueLabel
            x={130}
            y={92}
            size={16}
            captionSize={8}
            caption={copy.thumb.wait}
            value={`${span?.waitedMs ?? 0}ms`}
            tone={span ? "block" : "idle"}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
