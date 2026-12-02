import { COPY } from "@/entities/pattern/catalog/isolation-levels/copy";
import type { RecordedRun } from "@/entities/pattern/catalog/isolation-levels/replay";
import {
  runFor,
  type Anomaly,
  type SimulationParams,
} from "@/entities/pattern/catalog/isolation-levels/simulation";
import {
  liveOutcome,
  outcomeTone,
  sessionBlocked,
  shownView,
  stepNote,
  stepTone,
  stepVerb,
  waitSpans,
  type LiveOutcome,
  type Session,
  type StepNote,
} from "@/entities/pattern/catalog/isolation-levels/stage";
import { VERIFIED } from "@/entities/pattern/catalog/isolation-levels/verifiedRuns";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, StepBadge, TxLane } from "@/shared/sim/diagram";
import { INK } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)[keyof typeof COPY];

const WIDTH = 352;
const HEIGHT = 196;
const LANE_Y: Record<Session, number> = { T1: 72, T2: 132 };
const BADGE_R = 9;
const FIRST_X = 62;
const LAST_X = 324;
/** Verbs sit on the outer side of each lane, the result notes between the lanes. */
const VERB_Y: Record<Session, number> = { T1: 49, T2: 156 };
const NOTE_Y: Record<Session, number> = { T1: 94, T2: 110 };
const HOLD_MS = 2_200;
const STEP_MS = 800;

function engineOf(run: RecordedRun, copy: Copy): string {
  const product = run.db === "mysql" ? "MySQL" : "PostgreSQL";
  const version = VERIFIED.versions[run.db]?.image.split(":")[1] ?? "";
  return copy.observed(`${product} ${version} ${run.isolation}`);
}

function noteText(note: StepNote, copy: Copy, short = false): string {
  switch (note.kind) {
    case "value":
      return note.key ? `${note.key} ${note.value}` : note.value;
    case "rows":
      return copy.notes.rows(note.count);
    case "set":
      return note.text;
    case "insert":
      return copy.notes.insert;
    case "wait":
      return copy.notes.wait;
    case "skip":
      return copy.notes.skip;
    case "error":
      return short ? note.code : `ERROR ${note.code}`;
  }
}

function stepLine(run: RecordedRun, index: number, cursor: number, copy: Copy): string {
  const step = run.steps[index];
  if (!step) return "";
  const note = stepNote(run.scenario, step, shownView(run, index, cursor));
  const head = `${step.session} ${stepVerb(step)}`;
  return note ? `${head} ${noteText(note, copy)}` : head;
}

/**
 * The step issued last (or, when its session is still blocked, the statement it waits on), and
 * the waits that ended at this step.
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

/** Values a session's plain reads returned, joined. */
function readsOf(run: RecordedRun, session: string): string {
  return run.steps
    .filter((step) => step.session === session && step.action === "read" && step.result === "ok")
    .map((step) => step.value)
    .join(", ");
}

export function outcomeText(outcome: LiveOutcome, run: RecordedRun, copy: Copy): string {
  const name = `${copy.anomalies[run.scenario as Anomaly]} ${copy.outcomes[outcome.kind === "error" ? "hidden" : outcome.kind]}`;
  if (outcome.kind === "error")
    return `${name}: ${copy.outcomeSub.error(outcome.session, outcome.deadlock, outcome.afterWait)}`;
  if (run.scenario === "dirty-read")
    return `${name}: ${copy.outcomeSub.reads("T2", readsOf(run, "T2"))}`;
  if (run.scenario === "non-repeatable-read" || run.scenario === "phantom")
    return `${name}: ${copy.outcomeSub.reads("T1", readsOf(run, "T1"))}`;
  const commits = run.steps.filter(
    (step) => step.action === "commit" && step.result.startsWith("ok"),
  ).length;
  return `${name}: ${copy.outcomeSub.state(commits, run.final.state)}`;
}

/**
 * One recorded history looping like the card thumbnail, at about twice its size and without
 * controls: the two transactions' steps with what each returned, a caption for the step just
 * issued, and whether the anomaly happened once every step has run.
 */
export function IsolationLevelsScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const run = runFor(params);
  const count = run.steps.length;
  const period = STEP_MS * count + HOLD_MS;
  const time = useLoopTime(period, period - 1);
  const ended = time >= STEP_MS * count;
  const cursor = ended ? count : Math.floor(time / STEP_MS) + 1;
  const progress = ended ? 1 : (time % STEP_MS) / STEP_MS;
  const stepX = (n: number) => FIRST_X + ((n - 1) * (LAST_X - FIRST_X)) / (count - 1);
  const outcome = liveOutcome(run, cursor);
  const spans = waitSpans(run, cursor, progress);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={10.5}>
        {engineOf(run, copy)}
      </Label>
      <Label x={8} y={29} anchor="start" size={10.5} tone="on" weight={600}>
        {copy.anomalies[params.anomaly]}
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
        const tone = stepTone(view);
        const note = stepNote(run.scenario, step, view);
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
            {note && note.kind !== "skip" ? (
              <Label
                x={x}
                y={NOTE_Y[session]}
                size={9.5}
                weight={500}
                tone={tone === "block" ? "block" : "on"}
                mono
              >
                {noteText(note, copy, true)}
              </Label>
            ) : null}
          </g>
        );
      })}

      {ended ? (
        <Label x={WIDTH / 2} y={HEIGHT - 12} size={11.5} weight={700} tone={outcomeTone(outcome)}>
          {outcomeText(outcome, run, copy)}
        </Label>
      ) : (
        <Label x={WIDTH / 2} y={HEIGHT - 12} size={11} tone="on" mono>
          {captionAt(run, cursor, copy)}
        </Label>
      )}
    </Diagram>
  );
}
