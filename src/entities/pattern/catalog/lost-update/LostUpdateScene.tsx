import { COPY } from "@/entities/pattern/catalog/lost-update/copy";
import {
  findRun,
  STEP_COUNT,
  type RecordedRun,
  type RunKey,
  type Session,
} from "@/entities/pattern/catalog/lost-update/simulation";
import {
  counterAt,
  liveOutcome,
  outcomeTone,
  sessionBlocked,
  shownView,
  stepNote,
  stepTone,
  stepVerb,
  waitSpans,
  type LiveOutcome,
  type StepNote,
} from "@/entities/pattern/catalog/lost-update/stage";
import { VERIFIED } from "@/entities/pattern/catalog/lost-update/verifiedRuns";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { INK, PAPER } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)[keyof typeof COPY];

const WIDTH = 352;
const HEIGHT = 244;
const LANE_Y: Record<Session, number> = { T1: 58, T2: 116 };
const stepX = (n: number) => 64 + (n - 1) * 38;
const BADGE_R = 9;
/** Verbs sit on the outer side of each lane, the result notes between the lanes. */
const VERB_Y: Record<Session, number> = { T1: 33, T2: 141 };
const NOTE_Y: Record<Session, number> = { T1: 79, T2: 95 };
const TABLE = { x: 176, y: 186, w: 200, h: 44 } as const;
const PENDING_X: Record<Session, number> = { T1: 86, T2: 146 };

/** One step every STEP_MS, then the finished run stays on screen for HOLD_MS. */
const STEP_MS = 750;
const HOLD_MS = 2_200;
const PERIOD_MS = STEP_MS * STEP_COUNT + HOLD_MS;

/** "PostgreSQL 17.12" from the recorded image tag. */
export function engineOf(run: RecordedRun, copy: Copy): string {
  const product = run.db === "mysql" ? "MySQL" : "PostgreSQL";
  const version = VERIFIED.versions[run.db]?.image.split(":")[1] ?? "";
  return copy.observed(`${product} ${version} ${run.isolation}`);
}

function noteText(note: StepNote, copy: Copy): string {
  switch (note.kind) {
    case "read":
      return copy.notes.read(note.value);
    case "set":
      return copy.notes.set(note.value);
    case "add":
      return copy.notes.add;
    case "none":
      return copy.notes.none;
    case "wait":
      return copy.notes.wait;
    case "skip":
      return copy.notes.skip;
    case "error":
      return `ERROR ${note.code}`;
  }
}

function stepLine(run: RecordedRun, index: number, cursor: number, copy: Copy): string {
  const step = run.steps[index];
  if (!step) return "";
  const note = stepNote(step, shownView(run, index, cursor));
  const head = `${step.session} ${stepVerb(step)}`;
  return note ? `${head} ${noteText(note, copy)}` : head;
}

/**
 * The step issued last (or, when its session is still blocked, the statement it waits on), and
 * a wait that ended at this step.
 */
export function captionAt(run: RecordedRun, cursor: number, copy: Copy): string {
  const issued = cursor - 1;
  if (issued < 0) return "";
  const blockedOn =
    shownView(run, issued, cursor).kind === "pending"
      ? run.steps.findIndex(
          (step, index) =>
            step.session === run.steps[issued]?.session &&
            shownView(run, index, cursor).kind === "waiting",
        )
      : -1;
  const parts = [stepLine(run, blockedOn >= 0 ? blockedOn : issued, cursor, copy)];
  run.steps.forEach((step, index) => {
    if (index === issued || step.result === "skipped" || step.finishedAtStep !== cursor) return;
    parts.push(stepLine(run, index, cursor, copy));
  });
  return parts.join(", ");
}

export function outcomeText(outcome: LiveOutcome, run: RecordedRun, copy: Copy): string {
  const counter = counterAt(run, STEP_COUNT);
  const name = copy.outcomes[outcome.kind];
  switch (outcome.kind) {
    case "lost":
    case "both":
      return `${name}: ${copy.outcomeSub[outcome.kind](counter.increments, counter.value)}`;
    case "serialization":
      return `${name}: ${copy.outcomeSub.serialization(outcome.session, outcome.code, outcome.afterWait)}`;
    case "deadlock":
      return `${name}: ${copy.outcomeSub.deadlock(outcome.session, outcome.code)}`;
    case "conflict":
      return `${name}: ${copy.outcomeSub.conflict(outcome.session)}`;
    default:
      return name;
  }
}

/**
 * One recorded run looping like the card thumbnail, at about twice its size and without
 * controls: the two transactions' steps, the counter row with uncommitted writes, a caption for
 * the step just issued, and the outcome once every step has run.
 */
export function LostUpdateScene({ runKey }: { readonly runKey: RunKey }) {
  const copy = COPY[useLocale()];
  const run = findRun(VERIFIED, runKey);
  const time = useLoopTime(PERIOD_MS, PERIOD_MS - 1);
  const ended = time >= STEP_MS * STEP_COUNT;
  const cursor = ended ? STEP_COUNT : Math.floor(time / STEP_MS) + 1;
  const progress = ended ? 1 : (time % STEP_MS) / STEP_MS;
  const counter = counterAt(run, cursor);
  const outcome = liveOutcome(run, cursor);
  const lost = ended && outcome.kind === "lost";
  const spans = waitSpans(run, cursor, progress);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={10.5}>
        {engineOf(run, copy)}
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
          tone={sessionBlocked(run, session, cursor) ? "block" : undefined}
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
        const view = shownView(run, index, cursor);
        const tone = stepTone(step, view);
        const note = stepNote(step, view);
        const x = stepX(index + 1);
        const y = LANE_Y[session];
        return (
          <g key={index}>
            {index + 1 === cursor && !ended ? (
              <circle cx={x} cy={y} r={BADGE_R + 4} fill="none" stroke={INK} strokeWidth={1.2} />
            ) : null}
            <StepBadge x={x} y={y} n={index + 1} r={BADGE_R} tone={tone} />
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
                weight={500}
                tone={tone === "idle" ? "idle" : tone === "block" ? "block" : "on"}
                mono
              >
                {noteText(note, copy)}
              </Label>
            ) : null}
          </g>
        );
      })}

      <Label x={TABLE.x - TABLE.w / 2} y={156} anchor="start" size={10} mono>
        {`${copy.table} ${copy.tableSub}`}
      </Label>
      <Node
        x={TABLE.x}
        y={TABLE.y}
        w={TABLE.w}
        h={TABLE.h}
        radius={6}
        role="store"
        tone={lost ? "fail" : undefined}
      />
      {counter.pending.map((write) => (
        <g key={write.session}>
          <rect
            x={PENDING_X[write.session]}
            y={TABLE.y - 11}
            width={54}
            height={22}
            rx={3}
            fill={PAPER}
            stroke={INK}
            strokeWidth={1}
            strokeDasharray="3 2"
          />
          <text
            x={PENDING_X[write.session] + 27}
            y={TABLE.y + 0.5}
            fontSize={10}
            textAnchor="middle"
            dominantBaseline="middle"
            fill={INK}
            className="font-mono"
          >
            {`${write.session} ${write.value}`}
          </text>
        </g>
      ))}
      <Label x={232} y={TABLE.y} anchor="end" size={10} mono>
        {copy.thumb.value}
      </Label>
      <ValueLabel
        x={240}
        y={TABLE.y + 1}
        size={22}
        anchor="start"
        value={counter.value}
        tone={lost ? "fail" : "on"}
      />

      {ended ? (
        <Label x={WIDTH / 2} y={230} size={11.5} weight={700} tone={outcomeTone(outcome)}>
          {outcomeText(outcome, run, copy)}
        </Label>
      ) : (
        <Label x={WIDTH / 2} y={230} size={11} tone="on" mono>
          {captionAt(run, cursor, copy)}
        </Label>
      )}
    </Diagram>
  );
}
