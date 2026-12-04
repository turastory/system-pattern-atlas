import { sessionsOf, type RecordedRun } from "@/entities/pattern/catalog/isolation-levels/replay";
import {
  sessionBlocked,
  shownView,
  stepTone,
  waitSpans,
} from "@/entities/pattern/catalog/isolation-levels/stage";
import { COPY } from "@/entities/pattern/catalog/serializable-snapshot-isolation/copy";
import {
  onCallAt,
  reportOf,
  rowsAt,
  runFor,
  type SimulationParams,
} from "@/entities/pattern/catalog/serializable-snapshot-isolation/simulation";
import {
  liveOutcome,
  outcomeTone,
  stepNote,
  stepVerb,
  type LiveOutcome,
  type StepNote,
} from "@/entities/pattern/catalog/serializable-snapshot-isolation/stage";
import { VERIFIED } from "@/entities/pattern/catalog/serializable-snapshot-isolation/verifiedRuns";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { INK, PAPER, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)[keyof typeof COPY];

const WIDTH = 352;
const HEIGHT = 240;
/** Lane positions for two or three transactions. */
const LANES: Record<number, readonly number[]> = { 2: [56, 124], 3: [52, 96, 140] };
const BADGE_R = 9;
const FIRST_X = 58;
const LAST_X = 330;
const TABLE_Y = 182;
const BOX_H = 34;
const STEP_MS = 800;
const HOLD_MS = 2_600;
/** Runs longer than this leave the verbs to the caption, so labels don't run into each other. */
const MAX_VERB_STEPS = 8;

function engineOf(run: RecordedRun, copy: Copy): string {
  const version = VERIFIED.versions[run.db]?.image.split(":")[1] ?? "";
  return copy.observed(`PostgreSQL ${version} ${run.isolation}`);
}

function noteText(note: StepNote, copy: Copy): string {
  switch (note.kind) {
    case "rows":
      return copy.notes.rows(note.count);
    case "value":
      return note.text;
    case "write":
      return note.value === "off" ? `${note.id} off` : `${note.id}=${note.value}`;
    case "deferrable":
      return copy.notes.deferrable;
    case "wait":
      return copy.notes.wait;
    case "skip":
      return copy.notes.skip;
    case "error":
      return note.code;
  }
}

function captionAt(run: RecordedRun, cursor: number, copy: Copy): string {
  const parts: string[] = [];
  run.steps.forEach((step, index) => {
    const issuedNow = index === cursor - 1;
    const endedNow = step.finishedAtStep === cursor && step.result !== "skipped";
    if (!issuedNow && !endedNow) return;
    const note = stepNote(step, shownView(run, index, cursor));
    const head = `${step.session} ${stepVerb(step)}`;
    if (!note) parts.push(head);
    else if (note.kind === "error") parts.push(`${head}: ERROR ${note.code}`);
    else parts.push(`${head}: ${noteText(note, copy)}`);
  });
  return parts.join(", ");
}

function outcomeText(outcome: LiveOutcome, run: RecordedRun, copy: Copy, cursor: number) {
  const accounts = run.scenario.startsWith("read-only");
  switch (outcome.kind) {
    case "running":
      return copy.outcomes.running;
    case "waiting":
      return copy.outcomes.waiting(outcome.session);
    case "error":
      return copy.outcomes.error(outcome.session, outcome.code);
    case "retried":
      return copy.outcomes.retried(outcome.session, outcome.retry);
    case "anomaly":
      return accounts
        ? copy.outcomes.anomaly.accounts(reportOf(run, cursor) ?? "", run.final.state)
        : copy.outcomes.anomaly.doctors;
    case "waited":
      return copy.outcomes.waited(reportOf(run, cursor) ?? "");
    case "committed":
      return copy.outcomes.committed;
  }
}

/**
 * One recorded history looping like the card thumbnail, at about twice its size and without
 * controls: each transaction's steps, the rows they change, and how PostgreSQL ended the run.
 */
export function SsiScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const run = runFor(params);
  const count = run.steps.length;
  const period = STEP_MS * count + HOLD_MS;
  const time = useLoopTime(period, period - 1);
  const ended = time >= STEP_MS * count;
  const cursor = ended ? count : Math.floor(time / STEP_MS) + 1;
  const progress = ended ? 1 : (time % STEP_MS) / STEP_MS;
  const stepX = (n: number) => FIRST_X + ((n - 1) * (LAST_X - FIRST_X)) / (count - 1);
  const sessions = sessionsOf(run);
  const lanes = LANES[sessions.length] ?? LANES[3] ?? [];
  const laneY = (session: string) => lanes[sessions.indexOf(session)] ?? 0;
  const outcome = liveOutcome(run, cursor);
  const rows = rowsAt(run, cursor);
  const accounts = run.scenario.startsWith("read-only");
  const disjoint = run.scenario.startsWith("disjoint");
  const boxW = rows.length > 2 ? 58 : 70;
  const report = accounts ? reportOf(run, cursor) : null;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={10.5}>
        {engineOf(run, copy)}
      </Label>
      {sessions.map((session) => (
        <TxLane
          key={session}
          x={8}
          y={laneY(session)}
          w={336}
          label={session}
          chipWidth={30}
          fontSize={11}
          tone={sessionBlocked(run, session as "T1" | "T2", cursor) ? "block" : undefined}
        />
      ))}
      {waitSpans(run, cursor, progress).map((span) => (
        <Lane
          key={`${span.session}-${span.from}`}
          points={[
            [stepX(span.from), laneY(span.session)],
            [stepX(span.to), laneY(span.session)],
          ]}
          tone="block"
          weight={4}
          dashed={span.open}
          arrow={false}
        />
      ))}
      {run.steps.map((step, index) => {
        const view = shownView(run, index, cursor);
        const tone = stepTone(view);
        const note = stepNote(step, view);
        const x = stepX(index + 1);
        const y = laneY(step.session);
        return (
          <g key={index}>
            {index + 1 === cursor && !ended ? (
              <circle cx={x} cy={y} r={BADGE_R + 4} fill="none" stroke={INK} strokeWidth={1.2} />
            ) : null}
            <StepBadge x={x} y={y} n={index + 1} r={BADGE_R} tone={tone} />
            {count <= MAX_VERB_STEPS && view.kind !== "pending" ? (
              <Label x={x} y={y - 21} size={8.5}>
                {stepVerb(step)}
              </Label>
            ) : null}
            {note && note.kind !== "skip" ? (
              <Label
                x={x}
                y={note.kind === "deferrable" && count > MAX_VERB_STEPS ? y - 23 : y + 21}
                size={9}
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

      <Label x={8} y={TABLE_Y - 8} anchor="start" size={10} mono weight={600}>
        {accounts ? copy.tables.accounts : copy.tables.doctors}
      </Label>
      {rows.map((row, index) => {
        const x = 8 + index * (boxW + 6);
        const pending = row.pending !== null;
        return (
          <g key={row.id}>
            <rect
              x={x}
              y={TABLE_Y}
              width={boxW}
              height={BOX_H}
              rx={4}
              fill={PAPER}
              stroke={pending ? INK : WIRE}
              strokeDasharray={pending ? "3 2" : undefined}
            />
            <text
              x={x + boxW / 2}
              y={TABLE_Y + 10}
              fontSize={9}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={INK}
              className="font-mono"
            >
              {row.id}
            </text>
            <text
              x={x + boxW / 2}
              y={TABLE_Y + 25}
              fontSize={10}
              fontWeight={700}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={INK}
              className="font-mono"
            >
              {row.pending ? `${row.pending.value} (${row.pending.session})` : row.committed}
            </text>
          </g>
        );
      })}
      {accounts ? (
        <ValueLabel
          x={WIDTH - 70}
          y={TABLE_Y + 20}
          size={14}
          captionSize={10}
          caption={copy.report}
          value={report ?? "-"}
          tone={report === null ? "idle" : run.final.anomaly ? "fail" : "on"}
        />
      ) : disjoint ? null : (
        <ValueLabel
          x={WIDTH - 60}
          y={TABLE_Y + 20}
          size={22}
          captionSize={10}
          caption={copy.onCall}
          value={onCallAt(run, cursor)}
          tone={onCallAt(run, cursor) === 0 ? "fail" : "on"}
        />
      )}

      {ended ? (
        <Label x={WIDTH / 2} y={HEIGHT - 8} size={11.5} weight={700} tone={outcomeTone(outcome)}>
          {outcomeText(outcome, run, copy, cursor)}
        </Label>
      ) : (
        <Label x={WIDTH / 2} y={HEIGHT - 8} size={10} tone="on" mono>
          {captionAt(run, cursor, copy)}
        </Label>
      )}
    </Diagram>
  );
}
