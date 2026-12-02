import { COPY } from "@/entities/pattern/catalog/phantom-read/copy";
import {
  findRun,
  STEP_COUNT,
  stepView,
  tickAt,
  type RecordedRun,
  type RunKey,
  type Session,
} from "@/entities/pattern/catalog/phantom-read/simulation";
import {
  idList,
  isLockingRead,
  liveOutcome,
  outcomeTone,
  stepTone,
  stepVerb,
  storeAt,
  t1ResultAt,
  waitSpans,
  type LiveOutcome,
  type RowView,
} from "@/entities/pattern/catalog/phantom-read/stage";
import { VERIFIED } from "@/entities/pattern/catalog/phantom-read/verifiedRuns";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, StepBadge, TxLane } from "@/shared/sim/diagram";
import { FAINT, INK, PAPER, STATE, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)[keyof typeof COPY];

const WIDTH = 352;
const HEIGHT = 254;
const LANE_Y: Record<Session, number> = { T1: 68, T2: 126 };
const stepX = (n: number) => 64 + (n - 1) * 38;
const BADGE_R = 9;
/** Verbs sit on the outer side of each lane, the result notes between the lanes. */
const VERB_Y: Record<Session, number> = { T1: 43, T2: 151 };
const NOTE_Y: Record<Session, number> = { T1: 89, T2: 105 };
const TABLE = { x: 176, y: 202, w: 280, h: 40 } as const;
const BOX = { w: 30, h: 22, gap: 8 } as const;

/** One step every STEP_MS, then the finished run stays on screen for HOLD_MS. */
const STEP_MS = 750;
const HOLD_MS = 2_200;
const PERIOD_MS = STEP_MS * STEP_COUNT + HOLD_MS;

function engineOf(run: RecordedRun, copy: Copy): string {
  const product = run.db === "mysql" ? "MySQL" : "PostgreSQL";
  const version = VERIFIED.versions[run.db]?.image.split(":")[1] ?? "";
  return copy.observed(`${product} ${version} ${run.isolation}`);
}

interface Note {
  readonly text: string;
  readonly tone: Tone;
}

/** The short result of a step: the ids a read returned, the rows an UPDATE changed, a wait. */
function noteOf(run: RecordedRun, index: number, cursor: number, copy: Copy): Note | null {
  const step = run.steps[index];
  if (!step) return null;
  const view = stepView(step, index, cursor);
  if (view.kind === "waiting") return { text: copy.wait, tone: "block" };
  if (view.kind !== "done") return null;
  const result = t1ResultAt(tickAt(run, cursor).t1, index);
  const tone: Tone = result?.phantom ? "fail" : "on";
  if (step.action === "read" && step.ids) return { text: idList(step.ids), tone };
  if (step.action === "update") return { text: copy.rows(step.affected ?? 0), tone };
  if (step.action === "insert") return { text: "+4", tone: "on" };
  return null;
}

function stepLine(run: RecordedRun, index: number, cursor: number, copy: Copy): string {
  const step = run.steps[index];
  if (!step) return "";
  const verb = isLockingRead(step) ? "SELECT … FOR UPDATE" : stepVerb(step);
  const note = noteOf(run, index, cursor, copy);
  return `${step.session} ${verb}${note ? ` ${note.text}` : ""}`;
}

/** The step issued last, and a wait that ended at this step. */
export function captionAt(run: RecordedRun, cursor: number, copy: Copy): string {
  const issued = cursor - 1;
  if (issued < 0) return "";
  const parts = [stepLine(run, issued, cursor, copy)];
  run.steps.forEach((step, index) => {
    if (index !== issued && step.finishedAtStep === cursor)
      parts.push(stepLine(run, index, cursor, copy));
  });
  return parts.join(", ");
}

export function outcomeText(outcome: LiveOutcome, copy: Copy): string {
  const name = copy.outcomes[outcome.kind];
  switch (outcome.kind) {
    case "phantom": {
      const first = idList(outcome.first.ids ?? []);
      const sub =
        outcome.result.action === "read"
          ? copy.outcomeSub.read(first, idList(outcome.result.ids ?? []))
          : copy.outcomeSub.update(outcome.first.ids?.length ?? 0, outcome.result.affected ?? 0);
      return `${name}: ${sub}`;
    }
    case "blocked":
      return `${name}: ${copy.outcomeSub.blocked(outcome.done)}`;
    case "hidden":
      return `${name}: ${copy.outcomeSub.hidden(idList(outcome.seen))}`;
    default:
      return name;
  }
}

function RowBox({ row, x }: { readonly row: RowView; readonly x: number }) {
  const state = row.tone === "fail" || row.tone === "block" ? STATE[row.tone] : null;
  const empty = row.absent && !row.waiting;
  const dashed = row.absent || row.pending !== null;
  return (
    <g>
      <rect
        x={x}
        y={TABLE.y - BOX.h / 2}
        width={BOX.w}
        height={BOX.h}
        rx={3}
        fill={state ? state.soft : empty ? "none" : PAPER}
        stroke={state ? state.strong : row.pending || !empty ? INK : WIRE}
        strokeWidth={state ? 1.3 : 1}
        strokeDasharray={dashed ? "3 2" : undefined}
        opacity={row.inRange ? 1 : 0.6}
      />
      {empty ? null : (
        <text
          x={x + BOX.w / 2}
          y={TABLE.y + 0.5}
          fontSize={11}
          fontWeight={700}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={state ? state.ink : row.inRange ? INK : FAINT}
          className="font-mono"
        >
          {row.id}
        </text>
      )}
    </g>
  );
}

/**
 * One recorded run looping like the card thumbnail, at about twice its size and without
 * controls: the two transactions' steps with what T1's range statements returned, the orders
 * table, a caption for the step just issued, and the outcome once every step has run.
 */
export function PhantomReadScene({ runKey }: { readonly runKey: RunKey }) {
  const copy = COPY[useLocale()];
  const run = findRun(VERIFIED, runKey);
  const time = useLoopTime(PERIOD_MS, PERIOD_MS - 1);
  const ended = time >= STEP_MS * STEP_COUNT;
  const cursor = ended ? STEP_COUNT : Math.floor(time / STEP_MS) + 1;
  const progress = ended ? 1 : (time % STEP_MS) / STEP_MS;
  const tick = tickAt(run, cursor);
  const store = storeAt(run, cursor);
  const outcome = liveOutcome(run, cursor);
  const spans = waitSpans(run, cursor, progress);
  const left = TABLE.x - TABLE.w / 2;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5}>
        {engineOf(run, copy)}
      </Label>
      <Label x={8} y={26} anchor="start" size={10} mono>
        {`T1 ${copy.modes[run.mode as RunKey["mode"]]}`}
      </Label>
      {(["T1", "T2"] as const).map((session) => (
        <TxLane
          key={session}
          x={8}
          y={LANE_Y[session]}
          w={336}
          label={session}
          chipWidth={30}
          fontSize={11}
          tone={tick.sessions[session] === "waiting" ? "block" : undefined}
        />
      ))}
      {spans.map((span) => (
        <Lane
          key={`${span.session}-${span.from}`}
          points={[
            [stepX(span.from), LANE_Y[span.session]],
            [stepX(span.to), LANE_Y[span.session]],
          ]}
          tone="block"
          weight={4}
          dashed={span.open}
          arrow={false}
        />
      ))}
      {run.steps.map((step, index) => {
        const session = step.session as Session;
        const view = stepView(step, index, cursor);
        const note = noteOf(run, index, cursor, copy);
        const x = stepX(index + 1);
        const y = LANE_Y[session];
        return (
          <g key={index}>
            {index + 1 === cursor && !ended ? (
              <circle cx={x} cy={y} r={BADGE_R + 4} fill="none" stroke={INK} strokeWidth={1.2} />
            ) : null}
            <StepBadge x={x} y={y} n={index + 1} r={BADGE_R} tone={stepTone(view)} />
            {view.kind === "pending" ? null : (
              <Label x={x} y={VERB_Y[session]} size={9}>
                {stepVerb(step)}
              </Label>
            )}
            {note ? (
              <Label
                x={x}
                y={NOTE_Y[session]}
                size={9.5}
                weight={note.tone === "fail" ? 700 : 500}
                tone={note.tone}
                mono
              >
                {note.text}
              </Label>
            ) : null}
          </g>
        );
      })}

      <Label x={left} y={172} anchor="start" size={10} mono>
        {`${copy.table} ${copy.range}`}
      </Label>
      <Node x={TABLE.x} y={TABLE.y} w={TABLE.w} h={TABLE.h} radius={6} role="store" />
      {store.rows.map((row, index) => (
        <RowBox
          key={row.id}
          row={row}
          x={left + 14 + index * (BOX.w + BOX.gap) + (row.inRange ? 0 : 12)}
        />
      ))}
      {store.rows.some((row) => row.gapLock || row.waiting) ? (
        <Label x={left + TABLE.w - 12} y={TABLE.y} anchor="end" size={10} tone="block" mono>
          {copy.gapLock}
        </Label>
      ) : null}

      {ended ? (
        <Label x={WIDTH / 2} y={240} size={11.5} weight={700} tone={outcomeTone(outcome)}>
          {outcomeText(outcome, copy)}
        </Label>
      ) : (
        <Label x={WIDTH / 2} y={240} size={11} tone="on" mono>
          {captionAt(run, cursor, copy)}
        </Label>
      )}
    </Diagram>
  );
}
