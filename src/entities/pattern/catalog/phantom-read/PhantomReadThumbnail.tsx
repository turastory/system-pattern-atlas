import { COPY } from "@/entities/pattern/catalog/phantom-read/copy";
import {
  findRun,
  stepView,
  THUMBNAIL_KEY,
  THUMBNAIL_SCENARIO,
  thumbnailCursor,
  tickAt,
  type Session,
} from "@/entities/pattern/catalog/phantom-read/simulation";
import { idList, stepTone, storeAt } from "@/entities/pattern/catalog/phantom-read/stage";
import { VERIFIED } from "@/entities/pattern/catalog/phantom-read/verifiedRuns";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Node, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { INK, PAPER, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = findRun(VERIFIED, THUMBNAIL_KEY);
const LANE_Y: Record<Session, number> = { T1: 20, T2: 47 };
const stepX = (n: number) => 36 + (n - 1) * 18.6;

/**
 * The card loop: the recorded InnoDB REPEATABLE READ run with a plain SELECT, then an UPDATE
 * on the range, through the same stage helpers as the detail simulation. T1 reads 1,2, T2
 * inserts order 4 and commits, T1's UPDATE changes 3 rows and its next SELECT returns 1,2,4.
 */
export function PhantomReadThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const cursor = thumbnailCursor(time);
  const tick = tickAt(RUN, cursor);
  const store = storeAt(RUN, cursor);
  const lastRead = tick.t1.filter((result) => result.action === "read").at(-1);
  const phantom = tick.t1.some((result) => result.phantom);
  const rows = store.rows.filter((row) => row.inRange && !row.absent);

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
          <Node x={50} y={86} w={88} h={34} radius={6} role="store" />
          {rows.map((row, index) => {
            const state = row.tone === "fail" ? STATE.fail : null;
            const x = 12 + index * 26;
            return (
              <g key={row.id}>
                <rect
                  x={x}
                  y={76}
                  width={22}
                  height={20}
                  rx={3}
                  fill={state ? state.soft : PAPER}
                  stroke={state ? state.strong : row.pending ? INK : WIRE}
                  strokeWidth={state ? 1.3 : 1}
                  strokeDasharray={row.pending ? "3 2" : undefined}
                />
                <text
                  x={x + 11}
                  y={86.5}
                  fontSize={9}
                  fontWeight={700}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={state ? state.ink : INK}
                  className="font-mono"
                >
                  {row.id}
                </text>
              </g>
            );
          })}
          {lastRead?.ids ? (
            <ValueLabel
              x={136}
              y={92}
              size={18}
              captionSize={8}
              caption={copy.thumb.caption}
              value={idList(lastRead.ids)}
              tone={phantom ? "fail" : "on"}
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
