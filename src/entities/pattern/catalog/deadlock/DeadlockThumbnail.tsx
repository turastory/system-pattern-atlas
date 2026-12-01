import { COPY } from "@/entities/pattern/catalog/deadlock/copy";
import {
  runFor,
  THUMBNAIL_KEY,
  THUMBNAIL_SCENARIO,
  thumbnailCursor,
} from "@/entities/pattern/catalog/deadlock/simulation";
import {
  balancesAt,
  closingStep,
  graphAt,
  isCutBy,
  liveOutcome,
  stepTone,
  viewsAt,
  type Moment,
} from "@/entities/pattern/catalog/deadlock/stage";
import { VERIFIED } from "@/entities/pattern/catalog/deadlock/verifiedRuns";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, LoopMark, StepBadge, TxLane } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { INK, ROLE_FILL, STATE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = runFor(VERIFIED, THUMBNAIL_KEY);
const CLOSING = closingStep(RUN);
const LANE_Y: Record<string, number> = { T1: 13, T2: 35 };
const stepX = (n: number) => 30 + (n - 1) * 13.6;
const NODE = { w: 30, h: 17 };
/** T1 top left, row 2 top right, T2 bottom right, row 1 bottom left, as on the detail stage. */
const AT: Record<string, Point> = {
  T1: [26, 62],
  2: [96, 62],
  T2: [96, 98],
  1: [26, 98],
};
const SIDES = [
  { session: "T1", row: 2 },
  { session: "T2", row: 2 },
  { session: "T2", row: 1 },
  { session: "T1", row: 1 },
] as const;
/** Share of the step before the closing one during which the closed cycle is shown. */
const CYCLE_TAIL = 0.4;

/** The moment the loop is at: the closed cycle stands at the end of the step before it. */
function momentAt(time: number): Moment {
  const cursor = thumbnailCursor(time);
  const into = (time % THUMBNAIL_SCENARIO.stepMs) / THUMBNAIL_SCENARIO.stepMs;
  if (CLOSING !== null && cursor === CLOSING - 1 && into >= 1 - CYCLE_TAIL)
    return { cursor: CLOSING, cycle: true };
  return { cursor, cycle: false };
}

function ends(from: Point, to: Point): [Point, Point] {
  const horizontal = from[1] === to[1];
  const dir = horizontal ? Math.sign(to[0] - from[0]) : Math.sign(to[1] - from[1]);
  const w = NODE.w / 2 + 2.5;
  const h = NODE.h / 2 + 2.5;
  return horizontal
    ? [
        [from[0] + dir * w, from[1]],
        [to[0] - dir * w, to[1]],
      ]
    : [
        [from[0], from[1] + dir * h],
        [to[0], to[1] - dir * h],
      ];
}

/**
 * The card loop: the recorded MySQL 8.4 InnoDB run, through the same stage helpers as the
 * detail simulation. T1 and T2 each lock one account and ask for the other's; the square closes
 * into a cycle, InnoDB rolls T2 back with 1213, and T2's retry commits.
 */
export function DeadlockThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const moment = momentAt(time);
  const views = viewsAt(RUN, moment);
  const graph = graphAt(RUN, moment);
  const outcome = liveOutcome(RUN, moment);
  const balances = balancesAt(RUN, moment.cycle ? moment.cursor - 1 : moment.cursor);
  const failed = (session: string) =>
    RUN.steps.some((step, index) => step.session === session && views[index]?.kind === "failed") &&
    !RUN.steps.some(
      (step, index) =>
        step.session === session && step.action === "retry" && views[index]?.kind === "done",
    );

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
              r={index + 1 === moment.cursor ? 6.4 : 5.4}
              tone={stepTone(views[index] ?? { kind: "pending" })}
            />
          ))}

          {SIDES.map(({ session, row }) => {
            const holds = graph.holds[session]?.includes(row) ?? false;
            const waits = graph.waits[session] === row;
            const cut = !holds && !waits ? isCutBy(RUN, moment, session, row) : null;
            if (!holds && !waits && !cut) return null;
            const tx = AT[session] ?? [0, 0];
            const box = AT[row] ?? [0, 0];
            const [from, to] = holds ? ends(box, tx) : ends(tx, box);
            const tone: Tone = cut ? "fail" : waits ? "block" : "on";
            const mid: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
            return (
              <g key={`${session}-${row}`}>
                <Lane points={[from, to]} tone={tone} weight={1.4} dashed={!holds} arrow={!cut} />
                {cut ? (
                  <path
                    d={`M${mid[0] - 3.5} ${mid[1] - 3.5}L${mid[0] + 3.5} ${mid[1] + 3.5}M${mid[0] + 3.5} ${mid[1] - 3.5}L${mid[0] - 3.5} ${mid[1] + 3.5}`}
                    stroke={STATE.fail.strong}
                    strokeWidth={1.8}
                  />
                ) : null}
              </g>
            );
          })}
          {graph.cycle ? <LoopMark x={61} y={80} size={14} tone="block" /> : null}

          {(["T1", "T2"] as const).map((session) => {
            const [x, y] = AT[session] ?? [0, 0];
            const state =
              graph.waits[session] !== undefined ? "block" : failed(session) ? "fail" : null;
            const colours = state ? STATE[state] : null;
            return (
              <g key={session}>
                <rect
                  x={x - NODE.w / 2}
                  y={y - NODE.h / 2}
                  width={NODE.w}
                  height={NODE.h}
                  rx={5}
                  fill={colours ? colours.soft : ROLE_FILL.client}
                  stroke={colours ? colours.strong : INK}
                  strokeWidth={colours ? 1.4 : 1}
                />
                <text
                  x={x}
                  y={y + 0.5}
                  fontSize={8}
                  fontWeight={700}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={colours ? colours.ink : INK}
                  className="font-mono"
                >
                  {session}
                </text>
              </g>
            );
          })}
          {([1, 2] as const).map((id) => {
            const [x, y] = AT[id] ?? [0, 0];
            return (
              <g key={id}>
                <rect
                  x={x - NODE.w / 2}
                  y={y - NODE.h / 2}
                  width={NODE.w}
                  height={NODE.h}
                  rx={3}
                  fill={ROLE_FILL.store}
                  stroke={INK}
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={y + 0.5}
                  fontSize={8}
                  fontWeight={700}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={INK}
                  className="font-mono tabular-nums"
                >
                  {balances[id]}
                </text>
              </g>
            );
          })}

          {outcome.kind === "deadlock" ? (
            <text
              x={146}
              y={80}
              fontSize={12}
              fontWeight={700}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={STATE.fail.ink}
              className="font-mono"
            >
              {outcome.code}
            </text>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
