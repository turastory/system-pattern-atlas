import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/write-skew/copy";
import {
  findRun,
  STEP_COUNT,
  stepView,
  type RunKey,
  type Session,
} from "@/entities/pattern/catalog/write-skew/simulation";
import {
  liveOutcome,
  outcomeTone,
  shortStatement,
  stepNote,
  stepTone,
  stepVerb,
  storeAt,
  storeSlots,
  waitSpans,
  type LiveOutcome,
  type StepNote,
} from "@/entities/pattern/catalog/write-skew/stage";
import { VERIFIED } from "@/entities/pattern/catalog/write-skew/verifiedRuns";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import { INK, PAPER, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 246;

/** The card thumbnail at twice the size: two transaction lanes over the table. */
const LANE_Y: Record<Session, number> = { T1: 54, T2: 122 };
const stepX = (n: number) => 56 + (n - 1) * 37;
const ROW = { x: 8, y: 178, w: 72, h: 36, gap: 6 } as const;

const STEP_MS = 800;
const HOLD_MS = 2_000;

type Copy = (typeof COPY)["ko" | "en"];

function noteText(note: StepNote, copy: Copy): string {
  switch (note.kind) {
    case "rows":
      return copy.rows(note.rows);
    case "wait":
      return copy.wait;
    case "error":
      return `ERROR ${note.code}`;
    case "skip":
      return copy.skip;
  }
}

function outcomeText(outcome: LiveOutcome, copy: Copy): string {
  switch (outcome.kind) {
    case "running":
    case "held":
      return copy.outcomes[outcome.kind];
    case "broken":
      return `${copy.outcomes.broken}, ${copy.outcomeSub.broken}`;
    case "blocked":
      return `${copy.outcomes.blocked}, ${copy.outcomeSub.blocked(outcome.session, outcome.done)}`;
    case "serialization":
      return `${copy.outcomes.serialization}, ${copy.outcomeSub.serialization(outcome.session, outcome.code, outcome.afterWait)}`;
    case "deadlock":
      return `${copy.outcomes.deadlock}, ${copy.outcomeSub.deadlock(outcome.session, outcome.code)}`;
  }
}

/**
 * One recorded run, replayed step by step and looping like the card thumbnail: no controls.
 * The caption shows the statement just issued, and the outcome stays once every step has run.
 */
export function WriteSkewScene({ params }: { readonly params: RunKey }) {
  const copy = COPY[useLocale()];
  const run = useMemo(() => findRun(VERIFIED, params), [params]);
  const time = useLoopTime(STEP_MS * STEP_COUNT + HOLD_MS, STEP_MS * STEP_COUNT);
  const cursor = Math.min(STEP_COUNT, Math.floor(time / STEP_MS));
  const progress = cursor < STEP_COUNT ? time / STEP_MS - cursor : 0;
  const store = storeAt(run, cursor);
  const waits = waitSpans(run, cursor, progress);
  const ended = cursor >= STEP_COUNT;
  const outcome = liveOutcome(run, cursor);
  const current = cursor > 0 ? run.steps[cursor - 1] : undefined;
  const slots = storeSlots(params.scenario);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {`${copy.databases[params.db]}  ${params.isolation}${params.lockingRead ? `  ${copy.story.forUpdate}` : ""}`}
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
        />
      ))}
      {waits.map((span) => (
        <Lane
          key={`${span.session}-${span.from}`}
          points={[
            [stepX(span.from), LANE_Y[span.session]],
            [stepX(span.to), LANE_Y[span.session]],
          ]}
          tone="block"
          weight={5}
          arrow={false}
        />
      ))}
      {run.steps.map((step, index) => {
        const view = stepView(step, index, cursor);
        const note = stepNote(step, view);
        const y = LANE_Y[step.session as Session];
        const tone = stepTone(view);
        return (
          <g key={index}>
            <StepBadge
              x={stepX(index + 1)}
              y={y}
              n={index + 1}
              r={index + 1 === cursor ? 11 : 9.5}
              tone={tone}
              label={stepVerb(step)}
            />
            {note ? (
              <Label
                x={stepX(index + 1)}
                y={y + 24}
                size={10}
                mono
                tone={note.kind === "error" || note.kind === "wait" ? "block" : "on"}
              >
                {noteText(note, copy)}
              </Label>
            ) : null}
          </g>
        );
      })}

      <Label x={8} y={168} anchor="start" size={10.5} mono weight={600}>
        {`${copy.table[params.scenario]}  ${copy.rule[params.scenario]}`}
      </Label>
      {Array.from({ length: slots }, (_, index) => {
        const row = store.rows[index];
        const x = ROW.x + index * (ROW.w + ROW.gap);
        const state = row && (row.tone === "fail" || row.tone === "block") ? STATE[row.tone] : null;
        return (
          <g key={index}>
            <rect
              x={x}
              y={ROW.y}
              width={ROW.w}
              height={ROW.h}
              rx={4}
              fill={state ? state.soft : PAPER}
              stroke={state ? state.strong : row?.pending ? INK : WIRE}
              strokeWidth={state ? 1.4 : 1}
              strokeDasharray={row?.pending || row?.gap || !row ? "3 2" : undefined}
            />
            {row ? (
              <>
                <text
                  x={x + ROW.w / 2}
                  y={ROW.y + 12}
                  fontSize={9.5}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={state ? state.ink : INK}
                  className="font-mono"
                >
                  {row.name}
                </text>
                <text
                  x={x + ROW.w / 2}
                  y={ROW.y + 26}
                  fontSize={10.5}
                  fontWeight={700}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={state ? state.ink : INK}
                  className="font-mono"
                >
                  {row.gap ? copy.gap : row.value}
                </text>
              </>
            ) : null}
          </g>
        );
      })}
      <ValueLabel
        x={WIDTH - 42}
        y={ROW.y + 22}
        size={22}
        captionSize={10}
        caption={params.scenario === "doctors" ? copy.thumb.onCall : copy.story.booked}
        value={store.count}
        tone={store.violated ? "fail" : "on"}
      />

      {ended ? (
        <Label
          x={WIDTH - 8}
          y={237}
          anchor="end"
          size={11.5}
          weight={700}
          tone={outcomeTone(outcome)}
        >
          {outcomeText(outcome, copy)}
        </Label>
      ) : current ? (
        <Label x={WIDTH - 8} y={237} anchor="end" size={10} mono tone="on">
          {`${current.session} ${current.action === "begin" ? "BEGIN" : shortStatement(current)}`}
        </Label>
      ) : null}
    </Diagram>
  );
}
