import { COPY } from "@/entities/pattern/catalog/lost-update/copy";
import {
  findRun,
  THUMBNAIL_KEY,
  THUMBNAIL_SCENARIO,
  thumbnailCursor,
  type Session,
} from "@/entities/pattern/catalog/lost-update/simulation";
import {
  counterAt,
  liveOutcome,
  shownView,
  stepTone,
} from "@/entities/pattern/catalog/lost-update/stage";
import { VERIFIED } from "@/entities/pattern/catalog/lost-update/verifiedRuns";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Node, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { INK, PAPER } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = findRun(VERIFIED, THUMBNAIL_KEY);
const LANE_Y: Record<Session, number> = { T1: 20, T2: 47 };
const stepX = (n: number) => 36 + (n - 1) * 18.6;
const CELL_X: Record<Session, number> = { T1: 14, T2: 60 };

/**
 * The card loop: the recorded MySQL 8.4 InnoDB REPEATABLE READ run with a plain read, then
 * write, through the same stage helpers as the detail simulation. Both read 0, both write 1,
 * both commit, and the counter shows 1.
 */
export function LostUpdateThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const cursor = thumbnailCursor(time);
  const counter = counterAt(RUN, cursor);
  const lost = liveOutcome(RUN, cursor).kind === "lost";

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
              tone={stepTone(step, shownView(RUN, index, cursor))}
            />
          ))}
          <Node
            x={56}
            y={86}
            w={100}
            h={34}
            radius={6}
            role="store"
            tone={lost ? "fail" : undefined}
          />
          {counter.pending.map((write) => (
            <g key={write.session}>
              <rect
                x={CELL_X[write.session]}
                y={76}
                width={40}
                height={20}
                rx={3}
                fill={PAPER}
                stroke={INK}
                strokeWidth={1}
                strokeDasharray="3 2"
              />
              <text
                x={CELL_X[write.session] + 20}
                y={86.5}
                fontSize={8}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={INK}
                className="font-mono"
              >
                {`${write.session} ${write.value}`}
              </text>
            </g>
          ))}
          <ValueLabel
            x={140}
            y={92}
            size={20}
            captionSize={8}
            caption={copy.thumb.value}
            value={counter.value}
            tone={lost ? "fail" : "on"}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
