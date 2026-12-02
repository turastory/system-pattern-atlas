import { COPY } from "@/entities/pattern/catalog/deadlock/copy";
import { runFor, type Params } from "@/entities/pattern/catalog/deadlock/simulation";
import {
  balancesAt,
  errorCode,
  graphAt,
  isCutBy,
  liveOutcome,
  momentAt,
  outcomeTone,
  rowsChanged,
  stepArgument,
  stepTone,
  stepVerb,
  viewsAt,
  type LiveOutcome,
  type Moment,
} from "@/entities/pattern/catalog/deadlock/stage";
import { VERIFIED } from "@/entities/pattern/catalog/deadlock/verifiedRuns";
import type { RecordedRun } from "@/entities/pattern/catalog/gap-lock/replay";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, LoopMark, StepBadge, TxLane } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { INK, ROLE_FILL, STATE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)[keyof typeof COPY];

const WIDTH = 352;
const HEIGHT = 256;
const LANE_Y: Record<string, number> = { T1: 36, T2: 70 };
const stepX = (n: number) => 60 + (n - 1) * 27;
const BADGE_R = 9;
const NODE = { w: 60, h: 38 };
/** The thumbnail's square at twice the size: T1 top left, row 2 top right, T2 bottom right. */
const AT: Record<string, Point> = {
  T1: [60, 120],
  2: [190, 120],
  T2: [190, 186],
  1: [60, 186],
};
const SIDES = [
  { session: "T1", row: 2 },
  { session: "T2", row: 2 },
  { session: "T2", row: 1 },
  { session: "T1", row: 1 },
] as const;
const SIDE_X = 292;

/** One step every STEP_MS, then the finished run stays on screen for HOLD_MS. */
const STEP_MS = 550;
const HOLD_MS = 2_200;

function ends(from: Point, to: Point): [Point, Point] {
  const horizontal = from[1] === to[1];
  const dir = horizontal ? Math.sign(to[0] - from[0]) : Math.sign(to[1] - from[1]);
  const w = NODE.w / 2 + 4;
  const h = NODE.h / 2 + 4;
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

/** "MySQL 8.4.13" or "PostgreSQL 17.12" from the recorded image tag. */
function engineOf(run: RecordedRun, copy: Copy): string {
  const product = run.db === "mysql" ? "MySQL" : "PostgreSQL";
  const version = run.image.split(":")[1] ?? "";
  return copy.observed(`${product} ${version}`);
}

/**
 * The step issued last and what it got: `T2 UPDATE id=1 ERROR 1213`, or `wait` while its
 * statement is blocked. While the cycle stands, the cycle itself.
 */
export function captionAt(run: RecordedRun, moment: Moment, copy: Copy): string {
  if (moment.cycle) return copy.sub.cycle;
  const step = run.steps[moment.cursor - 1];
  const view = viewsAt(run, moment)[moment.cursor - 1];
  if (!step || !view) return "";
  const head = [step.session, stepVerb(step), stepArgument(step)].filter(Boolean).join(" ");
  if (view.kind === "waiting") return `${head} ${copy.wait}`;
  if (view.kind === "failed") return `${head} ERROR ${errorCode(step)}`;
  return head;
}

/** The line once every step has run. */
export function endText(run: RecordedRun, copy: Copy): string {
  const moment = { cursor: run.steps.length, cycle: false };
  const outcome = liveOutcome(run, moment);
  switch (outcome.kind) {
    case "deadlock":
      return `${copy.ends.deadlock}: ${outcome.victim} ERROR ${outcome.code}`;
    case "timeout":
      return `${copy.ends.timeout}, ${copy.total(balancesAt(run, run.steps.length).total)}`;
    case "queued":
      return `${copy.ends.queued}: ${copy.sub.queued(outcome.session)}`;
    default:
      return "";
  }
}

function sideValue(outcome: LiveOutcome, copy: Copy): string {
  switch (outcome.kind) {
    case "deadlock":
      return `${outcome.ms} ms`;
    default:
      return copy.values[outcome.kind];
  }
}

function sideSub(outcome: LiveOutcome): string | null {
  switch (outcome.kind) {
    case "deadlock":
      return `${outcome.victim} ${outcome.code}`;
    case "timeout":
      return `${outcome.sessions.join(", ")} 1205`;
    default:
      return null;
  }
}

/**
 * One recorded run looping like the card thumbnail, at about twice its size and without
 * controls: the two transactions' steps, the wait-for square between them and the two
 * accounts, the outcome beside it, and a caption for the step just issued.
 */
export function DeadlockScene({ params }: { readonly params: Params }) {
  const copy = COPY[useLocale()];
  const run = runFor(VERIFIED, params);
  const count = run.steps.length;
  const period = STEP_MS * count + HOLD_MS;
  const time = useLoopTime(period, period - 1);
  const ended = time >= STEP_MS * count;
  const cursor = ended ? count : Math.floor(time / STEP_MS) + 1;
  const progress = ended ? 1 : (time % STEP_MS) / STEP_MS;
  const moment = momentAt(run, cursor, progress);
  const views = viewsAt(run, moment);
  const graph = graphAt(run, moment);
  const outcome = liveOutcome(run, moment);
  const balances = balancesAt(run, moment.cycle ? moment.cursor - 1 : moment.cursor);
  const changed = rowsChanged(run, moment);
  const sub = sideSub(outcome);
  const failed = (session: string) =>
    run.steps.some((step, index) => step.session === session && views[index]?.kind === "failed") &&
    !run.steps.some(
      (step, index) =>
        step.session === session && step.action === "retry" && views[index]?.kind === "done",
    );

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5}>
        {engineOf(run, copy)}
      </Label>
      {(["T1", "T2"] as const).map((session) => (
        <TxLane
          key={session}
          x={8}
          y={LANE_Y[session] ?? 0}
          w={336}
          label={session}
          chipWidth={30}
          fontSize={11}
          tone={graph.waits[session] !== undefined ? "block" : undefined}
        />
      ))}
      {run.steps.map((step, index) => {
        const x = stepX(index + 1);
        const y = LANE_Y[step.session] ?? 0;
        return (
          <g key={index}>
            {index + 1 === moment.cursor && !ended ? (
              <circle cx={x} cy={y} r={BADGE_R + 4} fill="none" stroke={INK} strokeWidth={1.2} />
            ) : null}
            <StepBadge
              x={x}
              y={y}
              n={index + 1}
              r={BADGE_R}
              tone={stepTone(views[index] ?? { kind: "pending" })}
            />
          </g>
        );
      })}

      {SIDES.map(({ session, row }) => {
        const holds = graph.holds[session]?.includes(row) ?? false;
        const waits = graph.waits[session] === row;
        const cut = !holds && !waits ? isCutBy(run, moment, session, row) : null;
        if (!holds && !waits && !cut) return null;
        const tx = AT[session] ?? [0, 0];
        const box = AT[row] ?? [0, 0];
        const [from, to] = holds ? ends(box, tx) : ends(tx, box);
        const tone: Tone = cut ? "fail" : waits ? "block" : "on";
        const mid: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
        return (
          <g key={`${session}-${row}`}>
            <Lane points={[from, to]} tone={tone} weight={2} dashed={!holds} arrow={!cut} />
            {cut ? (
              <path
                d={`M${mid[0] - 6} ${mid[1] - 6}L${mid[0] + 6} ${mid[1] + 6}M${mid[0] + 6} ${mid[1] - 6}L${mid[0] - 6} ${mid[1] + 6}`}
                stroke={STATE.fail.strong}
                strokeWidth={2.4}
              />
            ) : null}
          </g>
        );
      })}
      {graph.cycle ? <LoopMark x={125} y={153} size={24} tone="block" /> : null}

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
              rx={7}
              fill={colours ? colours.soft : ROLE_FILL.client}
              stroke={colours ? colours.strong : INK}
              strokeWidth={colours ? 1.6 : 1.2}
            />
            <text
              x={x}
              y={y + 0.5}
              fontSize={13}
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
              rx={4}
              fill={ROLE_FILL.store}
              stroke={INK}
              strokeWidth={1.2}
            />
            <text
              x={x}
              y={y - 9}
              fontSize={8.5}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={INK}
              className="font-mono"
            >
              {copy.account(id)}
            </text>
            <text
              x={x}
              y={y + 8}
              fontSize={12}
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

      <Label x={SIDE_X} y={108} size={10}>
        {copy.outcome[outcome.kind]}
      </Label>
      <Label
        x={SIDE_X}
        y={130}
        size={16}
        weight={700}
        tone={outcomeTone(outcome.kind)}
        mono={outcome.kind === "deadlock" || outcome.kind === "timeout"}
      >
        {sideValue(outcome, copy)}
      </Label>
      {sub ? (
        <Label x={SIDE_X} y={151} size={10.5} tone={outcomeTone(outcome.kind)} mono>
          {sub}
        </Label>
      ) : null}
      {(["T1", "T2"] as const).map((session, index) => (
        <Label key={session} x={SIDE_X} y={180 + index * 16} size={10}>
          {`${session} ${copy.rowsChanged(changed[session] ?? 0)}`}
        </Label>
      ))}
      <Label x={SIDE_X} y={218} size={10} mono>
        {copy.total(balances.total)}
      </Label>

      {ended ? (
        <Label x={WIDTH / 2} y={244} size={11.5} weight={700} tone={outcomeTone(outcome.kind)}>
          {endText(run, copy)}
        </Label>
      ) : (
        <Label x={WIDTH / 2} y={244} size={11} tone="on" mono>
          {captionAt(run, moment, copy)}
        </Label>
      )}
    </Diagram>
  );
}
