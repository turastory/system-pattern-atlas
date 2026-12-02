import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/pessimistic-locking/copy";
import {
  findRun,
  type RecordedStep,
  type RunKey,
  type Session,
} from "@/entities/pattern/catalog/pessimistic-locking/simulation";
import {
  liveOutcome,
  outcomeTone,
  playback,
  sessionBlocked,
  shortStatement,
  stepNote,
  stepTone,
  storeAt,
  viewAt,
  waitSpans,
  type LiveOutcome,
  type RowView,
  type StepNote,
} from "@/entities/pattern/catalog/pessimistic-locking/stage";
import { VERIFIED } from "@/entities/pattern/catalog/pessimistic-locking/verifiedRuns";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, StepBadge, TxLane } from "@/shared/sim/diagram";
import { INK, PAPER, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)["ko" | "en"];

const WIDTH = 352;
const HEIGHT = 254;
const LANE_Y: Record<Session, number> = { T1: 52, T2: 112 };
const X0 = 52;
const X1 = 334;
/** Short gaps between statements play at this length; lock holds and waits play as recorded. */
const GAP_MS = 520;
const LEAD_MS = 300;
const HOLD_MS = 2_200;
const BOX = { y: 160, w: 104, h: 40, gap: 8 } as const;

function noteText(note: StepNote, copy: Copy): string {
  switch (note.kind) {
    case "rows":
    case "write":
      return note.text;
    case "none":
      return copy.notes.none;
    case "wait":
      return copy.notes.wait;
    case "error":
      return note.code;
    case "skip":
      return copy.notes.skip;
  }
}

function outcomeText(outcome: LiveOutcome, waitedMs: number, copy: Copy): string {
  const head = copy.outcomes[outcome.kind];
  switch (outcome.kind) {
    case "running":
      return "";
    case "waiting":
      return `${head}, ${copy.outcomeSub.waiting(outcome.session, outcome.verb, outcome.session === "T1" ? "T2" : "T1")}`;
    case "granted":
      return `${head}, ${copy.outcomeSub.granted(outcome.rows)}`;
    case "shared":
      return `${head}, ${copy.outcomeSub.shared(outcome.laterWaitMs)}`;
    case "waited":
      return `${head}, ${copy.outcomeSub.waited(outcome.rows, waitedMs)}`;
    case "skipped-to-next":
      return `${head}, ${copy.outcomeSub.skipped(outcome.rows, outcome.laterWaitMs)}`;
    case "nowait-error":
      return `${head}, ${copy.outcomeSub.nowait(outcome.code)}`;
    case "timeout":
      return `${head}, ${copy.outcomeSub.timeout(outcome.code, waitedMs)}`;
    case "deadlock":
      return `${head}, ${copy.outcomeSub.deadlock(outcome.code)}`;
    case "serialization-failure":
      return `${head}, ${copy.outcomeSub.serialization(outcome.code, waitedMs)}`;
  }
}

/** The statement for the caption: a locking read keeps only its locking clause. */
function captionStatement(step: RecordedStep): string {
  if (step.action === "begin") return shortStatement(step);
  if (step.action !== "lock") return step.statement;
  const clause = step.statement.slice(step.statement.indexOf(" FOR "));
  const where = /WHERE (id = \d+|owner = '\w+')/.exec(step.statement)?.[0];
  return where ? `SELECT ... ${where}${clause}` : `SELECT ...${clause}`;
}

function rowName(row: RowView): string {
  return row.owner ? `id=${row.id} ${row.owner}` : `id=${row.id}`;
}

function RowBox({ row, x, copy }: { row: RowView; x: number; copy: Copy }) {
  const waited = row.waiters.length > 0;
  const lines = [
    ...row.holders.map((hold) => ({
      text: hold.scanned
        ? copy.story.scanned(hold.session)
        : copy.story.holds(hold.session, hold.mode === "share" ? "FOR SHARE" : "FOR UPDATE"),
      waits: false,
    })),
    ...row.waiters.map((session) => ({ text: copy.waiter(session), waits: true })),
  ];
  return (
    <g>
      <rect
        x={x}
        y={BOX.y}
        width={BOX.w}
        height={BOX.h}
        rx={4}
        fill={waited ? STATE.block.soft : PAPER}
        stroke={waited ? STATE.block.strong : row.holders.length > 0 ? INK : WIRE}
        strokeWidth={row.holders.length > 0 || waited ? 1.4 : 1}
      />
      <Label x={x + 8} y={BOX.y + 11} anchor="start" size={9} mono>
        {rowName(row)}
      </Label>
      <text
        x={x + 8}
        y={BOX.y + 28}
        fontSize={row.committed.length > 4 ? 11.5 : 13}
        fontWeight={700}
        dominantBaseline="middle"
        fill={INK}
        className="font-mono tabular-nums"
      >
        {row.committed}
      </text>
      {row.pending ? (
        <g>
          <rect
            x={x + BOX.w - 45}
            y={BOX.y + 21}
            width={40}
            height={14}
            rx={2}
            fill={PAPER}
            stroke={INK}
            strokeWidth={0.8}
            strokeDasharray="2 1.5"
          />
          <Label x={x + BOX.w - 25} y={BOX.y + 28.5} size={8.5} mono tone="on">
            {`${row.pending.session} ${row.pending.value}`}
          </Label>
        </g>
      ) : null}
      {lines.map((line, index) => (
        <Label
          key={line.text}
          x={x + BOX.w / 2}
          y={BOX.y + BOX.h + 10 + index * 12}
          size={9}
          mono
          tone={line.waits ? "block" : "on"}
        >
          {line.text}
        </Label>
      ))}
    </g>
  );
}

/**
 * One recorded run, looping like the card thumbnail with no controls: badges on the recorded
 * clock with short gaps stretched, a lock wait as a bar, the rows with who holds and who waits,
 * the statement just sent, and the outcome once the run ends.
 */
export function PessimisticLockingScene({ runKey }: { readonly runKey: RunKey }) {
  const copy = COPY[useLocale()];
  const run = useMemo(() => findRun(VERIFIED, runKey), [runKey]);
  const play = useMemo(() => playback(run, GAP_MS, LEAD_MS), [run]);
  const first = play.issueAt[0] ?? 0;
  const stageX = (stageMs: number) =>
    X0 + ((Math.max(first, stageMs) - first) / (play.endMs - first)) * (X1 - X0);
  const clockX = (clock: number) => stageX(play.stageAt(clock));

  const time = useLoopTime(play.endMs + HOLD_MS, play.endMs + 100);
  const clock = play.clockAt(Math.min(time, play.endMs));
  const ended = time >= play.endMs;
  const store = storeAt(run, clock);
  const spans = waitSpans(run, clock);
  const outcome = liveOutcome(run, clock);
  const sent = run.steps.filter((_, index) => (play.issueAt[index] ?? 0) <= time);
  const current = sent.at(-1);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {`${copy.databases[runKey.db]}  ${runKey.isolation}`}
      </Label>

      {(["T1", "T2"] as const).map((session) => (
        <TxLane
          key={session}
          x={8}
          y={LANE_Y[session]}
          w={336}
          label={session}
          chipWidth={30}
          fontSize={12}
          tone={sessionBlocked(run, session, clock) ? "block" : undefined}
        />
      ))}
      {spans.map((span) => {
        const from = clockX(span.from) + 9;
        const to = Math.max(from, clockX(span.to));
        return (
          <g key={span.index}>
            <Lane
              points={[
                [from, LANE_Y[span.session]],
                [to, LANE_Y[span.session]],
              ]}
              tone="block"
              weight={5}
              dashed={span.open}
              arrow={false}
            />
            <Label x={(from + to) / 2} y={LANE_Y[span.session] - 17} size={9.5} mono tone="block">
              {`${span.waitedMs} ms`}
            </Label>
          </g>
        );
      })}
      {run.steps.map((step, index) => {
        const view = viewAt(run, index, clock);
        const note = stepNote(step, view);
        const x = stageX(play.issueAt[index] ?? 0);
        const y = LANE_Y[step.session as Session];
        return (
          <g key={index}>
            <StepBadge
              x={x}
              y={y}
              n={index + 1}
              r={step === current && !ended ? 10.5 : 9}
              tone={stepTone(view)}
            />
            {note ? (
              <Label
                x={x}
                y={y + 22}
                size={9.5}
                mono
                tone={note.kind === "wait" || note.kind === "error" ? "block" : "on"}
              >
                {noteText(note, copy)}
              </Label>
            ) : null}
          </g>
        );
      })}

      <Label x={8} y={150} anchor="start" size={10.5} mono weight={600}>
        {store.table}
      </Label>
      {store.rows.map((row, index) => (
        <RowBox key={row.id} row={row} x={8 + index * (BOX.w + BOX.gap)} copy={copy} />
      ))}

      {ended ? (
        <Label
          x={WIDTH - 8}
          y={HEIGHT - 10}
          anchor="end"
          size={10.5}
          weight={700}
          tone={outcomeTone(outcome)}
        >
          {outcomeText(outcome, spans.at(-1)?.waitedMs ?? 0, copy)}
        </Label>
      ) : current ? (
        <Label x={WIDTH - 8} y={HEIGHT - 10} anchor="end" size={9} mono tone="on">
          {`${current.session} ${captionStatement(current)}`}
        </Label>
      ) : null}
    </Diagram>
  );
}
