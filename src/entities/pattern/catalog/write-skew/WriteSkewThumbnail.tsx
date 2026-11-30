import { COPY } from "@/entities/pattern/catalog/write-skew/copy";
import {
  findRun,
  stepView,
  THUMBNAIL_KEY,
  THUMBNAIL_SCENARIO,
  thumbnailCursor,
  type Session,
} from "@/entities/pattern/catalog/write-skew/simulation";
import { stepTone, storeAt } from "@/entities/pattern/catalog/write-skew/stage";
import { VERIFIED } from "@/entities/pattern/catalog/write-skew/verifiedRuns";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Node, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { INK, PAPER, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = findRun(VERIFIED, THUMBNAIL_KEY);
const LANE_Y: Record<Session, number> = { T1: 20, T2: 47 };
const stepX = (n: number) => 36 + (n - 1) * 18.6;

/**
 * The card loop: the recorded PostgreSQL REPEATABLE READ run of the on-call doctors, through
 * the same stage helpers as the detail simulation. Both read two on call, both go off call,
 * both commit, and nobody is left on call.
 */
export function WriteSkewThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const cursor = thumbnailCursor(time);
  const store = storeAt(RUN, cursor);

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
          <Node
            x={58}
            y={86}
            w={104}
            h={34}
            radius={6}
            role="store"
            tone={store.violated ? "fail" : undefined}
          />
          {store.rows.map((row, index) => {
            const state = row.tone === "fail" || row.tone === "block" ? STATE[row.tone] : null;
            const x = 12 + index * 48;
            return (
              <g key={row.id}>
                <rect
                  x={x}
                  y={76}
                  width={44}
                  height={20}
                  rx={3}
                  fill={state ? state.soft : PAPER}
                  stroke={state ? state.strong : row.pending ? INK : WIRE}
                  strokeWidth={state ? 1.3 : 1}
                  strokeDasharray={row.pending ? "3 2" : undefined}
                />
                <text
                  x={x + 22}
                  y={86.5}
                  fontSize={8}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={state ? state.ink : INK}
                  className="font-mono"
                >
                  {row.value}
                </text>
              </g>
            );
          })}
          <ValueLabel
            x={142}
            y={92}
            size={20}
            captionSize={8}
            caption={copy.thumb.onCall}
            value={store.count}
            tone={store.violated ? "fail" : "on"}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
