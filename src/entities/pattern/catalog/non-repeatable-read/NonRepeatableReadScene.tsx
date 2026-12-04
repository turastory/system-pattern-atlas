import { COPY } from "@/entities/pattern/catalog/non-repeatable-read/copy";
import {
  findRun,
  NO_ROW,
  STEP_COUNT,
  stepView,
  tickAt,
  type RecordedRun,
  type RunKey,
  type Session,
} from "@/entities/pattern/catalog/non-repeatable-read/simulation";
import {
  liveOutcome,
  outcomeTone,
  stepNote,
  stepStatement,
  stepTone,
  stepVerb,
  waitSpans,
  type LiveOutcome,
} from "@/entities/pattern/catalog/non-repeatable-read/stage";
import { VERIFIED } from "@/entities/pattern/catalog/non-repeatable-read/verifiedRuns";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { INK, PAPER, STATE, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)[keyof typeof COPY];

const WIDTH = 352;
const HEIGHT = 250;
const LANE_Y: Record<Session, number> = { T1: 66, T2: 124 };
const stepX = (n: number) => 62 + (n - 1) * 45;
const BADGE_R = 9;
/** Verbs sit on the outer side of each lane, the result notes between the lanes. */
const VERB_Y: Record<Session, number> = { T1: 43, T2: 147 };
const NOTE_Y: Record<Session, number> = { T1: 87, T2: 103 };
const BOX = { y: 184, w: 104, h: 36 } as const;
const BOX_X = { committed: 8, uncommitted: 120 } as const;

/** One step every STEP_MS, then the finished run stays on screen for HOLD_MS. */
const STEP_MS = 800;
const HOLD_MS = 2_400;
const PERIOD_MS = STEP_MS * STEP_COUNT + HOLD_MS;

function engineOf(run: RecordedRun, copy: Copy): string {
  const product = run.db === "mysql" ? "MySQL" : "PostgreSQL";
  const version = VERIFIED.versions[run.db]?.image.split(":")[1] ?? "";
  return copy.observed(`${product} ${version} ${run.isolation}`);
}

function stepLine(run: RecordedRun, index: number, cursor: number, copy: Copy): string {
  const step = run.steps[index];
  if (!step) return "";
  const note = stepNote(run, index, cursor);
  const text =
    note?.kind === "wait" ? copy.wait : note?.kind === "error" ? `ERROR ${note.text}` : note?.text;
  const verb =
    step.action === "write" && stepVerb(step) === "UPDATE"
      ? "UPDATE price = 120"
      : stepStatement(step);
  return `${step.session} ${verb}${text && step.action === "read" ? ` ${valueText(text, copy)}` : ""}`;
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

/** A price as the stage writes it: the number, or the missing row in words. */
function valueText(value: string, copy: Copy): string {
  return value === NO_ROW ? copy.noRow : value;
}

export function outcomeText(outcome: LiveOutcome, copy: Copy): string {
  const name = copy.outcomes[outcome.kind];
  switch (outcome.kind) {
    case "non-repeatable":
      return `${name}: ${copy.outcomeSub.changed(valueText(outcome.first.value ?? "", copy), valueText(outcome.second.value ?? "", copy))}`;
    case "aborted":
      return `${name}: ${copy.outcomeSub.aborted(outcome.code)}`;
    case "blocked":
      return `${name}: ${copy.outcomeSub.blocked(outcome.done)}`;
    case "snapshot":
      return `${name}: ${copy.outcomeSub.snapshot(valueText(outcome.value, copy), valueText(outcome.committed, copy))}`;
    default:
      return name;
  }
}

function ValueBox({
  x,
  caption,
  value,
  pending,
  tone,
}: {
  readonly x: number;
  readonly caption: string;
  readonly value: string | null;
  readonly pending: boolean;
  readonly tone: Tone;
}) {
  const state = tone === "fail" || tone === "block" ? STATE[tone] : null;
  return (
    <g>
      <rect
        x={x}
        y={BOX.y}
        width={BOX.w}
        height={BOX.h}
        rx={4}
        fill={value === null ? "none" : state ? state.soft : PAPER}
        stroke={state ? state.strong : value === null ? WIRE : INK}
        strokeWidth={state ? 1.3 : 1}
        strokeDasharray={pending || value === null ? "3 2" : undefined}
      />
      <text
        x={x + BOX.w / 2}
        y={BOX.y + 11}
        fontSize={9.5}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={state ? state.ink : INK}
      >
        {caption}
      </text>
      {value === null ? null : (
        <text
          x={x + BOX.w / 2}
          y={BOX.y + 25}
          fontSize={12}
          fontWeight={700}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={state ? state.ink : INK}
          className="font-mono"
        >
          {value}
        </text>
      )}
    </g>
  );
}

/**
 * One recorded run looping like the card thumbnail, at about twice its size and without
 * controls: the two transactions' steps with what T1's reads returned, the committed price and
 * T2's uncommitted write, a caption for the step just issued, and the outcome at the end.
 */
export function NonRepeatableReadScene({ runKey }: { readonly runKey: RunKey }) {
  const copy = COPY[useLocale()];
  const run = findRun(VERIFIED, runKey);
  const time = useLoopTime(PERIOD_MS, PERIOD_MS - 1);
  const ended = time >= STEP_MS * STEP_COUNT;
  const cursor = ended ? STEP_COUNT : Math.floor(time / STEP_MS) + 1;
  const progress = ended ? 1 : (time % STEP_MS) / STEP_MS;
  const tick = tickAt(run, cursor);
  const outcome = liveOutcome(run, cursor);
  const spans = waitSpans(run, cursor, progress);
  const lastRead = tick.reads.at(-1);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5}>
        {engineOf(run, copy)}
      </Label>
      <Label x={8} y={26} anchor="start" size={10} mono>
        {copy.modes[run.mode as RunKey["mode"]]}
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
        const note = stepNote(run, index, cursor);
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
                size={10}
                weight={note.tone === "fail" ? 700 : 500}
                tone={note.tone}
                mono
              >
                {note.kind === "wait"
                  ? copy.wait
                  : note.kind === "error"
                    ? `ERROR ${note.text}`
                    : note.kind === "value"
                      ? valueText(note.text, copy)
                      : note.text}
              </Label>
            ) : null}
          </g>
        );
      })}

      <Label x={8} y={172} anchor="start" size={10} mono>
        {copy.table}
      </Label>
      <ValueBox
        x={BOX_X.committed}
        caption={copy.committed}
        value={valueText(tick.committed, copy)}
        pending={false}
        tone="on"
      />
      <ValueBox
        x={BOX_X.uncommitted}
        caption={copy.uncommitted}
        value={tick.uncommitted === null ? null : valueText(tick.uncommitted, copy)}
        pending
        tone="on"
      />
      {lastRead ? (
        <ValueLabel
          x={292}
          y={208}
          size={lastRead.value === null || lastRead.value === NO_ROW ? 15 : 22}
          captionSize={10}
          caption={copy.t1Reads}
          value={
            lastRead.value === null
              ? `ERROR ${lastRead.error ?? ""}`
              : valueText(lastRead.value, copy)
          }
          tone={lastRead.changed ? "fail" : lastRead.error ? "block" : "on"}
        />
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
