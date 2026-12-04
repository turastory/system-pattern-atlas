import type { RecordedRun, RecordedStep } from "@/entities/pattern/catalog/isolation-levels/replay";
import {
  sessionBlocked,
  shownView,
  stepTone,
  stepVerb,
  waitSpans,
  type Session,
} from "@/entities/pattern/catalog/isolation-levels/stage";
import { COPY } from "@/entities/pattern/catalog/read-skew/copy";
import {
  accountOf,
  accountsAt,
  readerAt,
  runFor,
  type SimulationParams,
} from "@/entities/pattern/catalog/read-skew/simulation";
import {
  liveOutcome,
  outcomeTone,
  stepNote,
  type LiveOutcome,
  type StepNote,
} from "@/entities/pattern/catalog/read-skew/stage";
import { VERIFIED } from "@/entities/pattern/catalog/read-skew/verifiedRuns";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { INK, PAPER, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)[keyof typeof COPY];

const WIDTH = 352;
const HEIGHT = 232;
const LANE_Y: Record<Session, number> = { T1: 64, T2: 124 };
/** Verbs sit on the outer side of each lane, the result notes between the lanes. */
const VERB_Y: Record<Session, number> = { T1: 41, T2: 148 };
const NOTE_Y: Record<Session, number> = { T1: 86, T2: 102 };
const BADGE_R = 9;
const VERB_LINE = 12.5;
const FIRST_X = 62;
const LAST_X = 324;
const BOX = { x: 8, y: 168, w: 76, h: 32, gap: 10 } as const;
const STEP_MS = 800;
const HOLD_MS = 2_400;

function engineOf(run: RecordedRun, copy: Copy): string {
  const product = run.db === "mysql" ? "MySQL" : "PostgreSQL";
  const version = VERIFIED.versions[run.db]?.image.split(":")[1] ?? "";
  return copy.observed(`${product} ${version} ${run.isolation}`);
}

export function noteText(note: StepNote, copy: Copy): string {
  switch (note.kind) {
    case "read":
      return `${note.account} ${note.value}`;
    case "write":
      return `${note.account} ${note.delta > 0 ? "+" : "-"}${Math.abs(note.delta)}`;
    case "wait":
      return copy.notes.wait;
    case "skip":
      return copy.notes.skip;
    case "error":
      return note.code;
  }
}

function stepLine(run: RecordedRun, step: RecordedStep, index: number, cursor: number, copy: Copy) {
  const account = accountOf(step.statement);
  const head = `${step.session} ${stepVerb(step)}${account && step.action !== "commit" ? ` ${account}` : ""}`;
  const note = stepNote(step, shownView(run, index, cursor));
  if (!note || note.kind === "read" || note.kind === "write") {
    if (note?.kind === "read") return `${head}: ${note.value}`;
    return head;
  }
  return `${head}: ${note.kind === "error" ? `ERROR ${note.code}` : noteText(note, copy)}`;
}

/**
 * A two-word verb (FOR SHARE) is stacked on two lines, away from the lane, so that it fits
 * between neighbouring badges.
 */
function verbLines(verb: string, session: Session) {
  const words = verb.split(" ");
  const away = session === "T1" ? -VERB_LINE : VERB_LINE;
  const ordered = session === "T1" ? [...words].reverse() : words;
  return ordered.map((text, index) => ({ text, y: VERB_Y[session] + index * away }));
}

/** The step issued last, plus any wait that ended at this step. */
function captionAt(run: RecordedRun, cursor: number, copy: Copy): string {
  const parts: string[] = [];
  const last = run.steps[cursor - 1];
  if (last && shownView(run, cursor - 1, cursor).kind !== "pending")
    parts.push(stepLine(run, last, cursor - 1, cursor, copy));
  run.steps.forEach((step, index) => {
    if (index === cursor - 1 || step.finishedAtStep !== cursor || step.result === "skipped") return;
    parts.push(stepLine(run, step, index, cursor, copy));
  });
  return parts.join(", ");
}

function outcomeText(outcome: LiveOutcome, copy: Copy): string {
  switch (outcome.kind) {
    case "running":
      return copy.outcomes.running;
    case "waiting":
      return copy.outcomes.waiting(outcome.session);
    case "error":
      return copy.outcomes.error(outcome.session, outcome.code);
    case "skew":
      return copy.outcomes.skew(outcome.sum);
    case "consistent":
      return copy.outcomes.consistent(outcome.sum);
  }
}

/**
 * One recorded history looping like the card thumbnail, at about twice its size and without
 * controls: the two transactions' steps, the committed balances with T2's uncommitted writes, and
 * the sum of what T1 read.
 */
export function ReadSkewScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const run = runFor(params);
  const count = run.steps.length;
  const period = STEP_MS * count + HOLD_MS;
  const time = useLoopTime(period, period - 1);
  const ended = time >= STEP_MS * count;
  const cursor = ended ? count : Math.floor(time / STEP_MS) + 1;
  const progress = ended ? 1 : (time % STEP_MS) / STEP_MS;
  const stepX = (n: number) => FIRST_X + ((n - 1) * (LAST_X - FIRST_X)) / (count - 1);
  const accounts = accountsAt(run, cursor);
  const reader = readerAt(run, cursor);
  const outcome = liveOutcome(run, cursor);
  const sumTone = reader.sum === null ? "idle" : outcomeTone(outcome);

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
      {waitSpans(run, cursor, progress).map((span) => (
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
        const note = stepNote(step, view);
        const x = stepX(index + 1);
        return (
          <g key={index}>
            {index + 1 === cursor && !ended ? (
              <circle
                cx={x}
                cy={LANE_Y[session]}
                r={BADGE_R + 4}
                fill="none"
                stroke={INK}
                strokeWidth={1.2}
              />
            ) : null}
            <StepBadge x={x} y={LANE_Y[session]} n={index + 1} r={BADGE_R} tone={tone} />
            {view.kind === "pending"
              ? null
              : verbLines(stepVerb(step), session).map((line) => (
                  <Label key={line.text} x={x} y={line.y} size={8.5}>
                    {line.text}
                  </Label>
                ))}
            {note && note.kind !== "skip" ? (
              <Label
                x={x}
                y={NOTE_Y[session]}
                size={9.5}
                weight={500}
                tone={tone === "block" ? "block" : "on"}
                mono
              >
                {noteText(note, copy)}
              </Label>
            ) : null}
          </g>
        );
      })}

      <Label x={BOX.x} y={BOX.y - 8} anchor="start" size={10} mono weight={600}>
        {copy.table}
      </Label>
      {accounts.map((account, index) => {
        const x = BOX.x + index * (BOX.w + BOX.gap);
        const pending = account.pending !== null;
        return (
          <g key={account.id}>
            <rect
              x={x}
              y={BOX.y}
              width={BOX.w}
              height={BOX.h}
              rx={4}
              fill={PAPER}
              stroke={pending ? INK : WIRE}
              strokeDasharray={pending ? "3 2" : undefined}
            />
            <text
              x={x + 8}
              y={BOX.y + BOX.h / 2}
              fontSize={10}
              dominantBaseline="middle"
              fill={INK}
              className="font-mono"
            >
              {account.id}
            </text>
            <text
              x={x + BOX.w - 8}
              y={BOX.y + BOX.h / 2}
              fontSize={12}
              fontWeight={700}
              textAnchor="end"
              dominantBaseline="middle"
              fill={INK}
              className="font-mono"
            >
              {pending ? `${account.pending}` : account.committed}
            </text>
            {pending ? (
              <text
                x={x + 22}
                y={BOX.y + BOX.h / 2}
                fontSize={8.5}
                dominantBaseline="middle"
                fill={STATE.block.ink}
                className="font-mono"
              >
                T2
              </text>
            ) : null}
          </g>
        );
      })}
      <ValueLabel
        x={WIDTH - 60}
        y={BOX.y + 22}
        size={22}
        captionSize={10}
        caption={copy.sum}
        value={reader.sum ?? "-"}
        tone={sumTone}
      />

      {ended ? (
        <Label x={WIDTH / 2} y={HEIGHT - 10} size={11.5} weight={700} tone={outcomeTone(outcome)}>
          {outcomeText(outcome, copy)}
        </Label>
      ) : (
        <Label x={WIDTH / 2} y={HEIGHT - 10} size={10.5} tone="on" mono>
          {captionAt(run, cursor, copy)}
        </Label>
      )}
    </Diagram>
  );
}
