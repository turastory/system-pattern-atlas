import { useRef, useState } from "react";

import { COPY } from "@/entities/pattern/catalog/write-skew/copy";
import {
  findRun,
  STEP_COUNT,
  stepView,
  type Database,
  type Isolation,
  type RecordedRun,
  type RunKey,
  type Scenario,
  type Session,
} from "@/entities/pattern/catalog/write-skew/simulation";
import {
  activeHops,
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
  type RowView,
  type StepNote,
} from "@/entities/pattern/catalog/write-skew/stage";
import { VERIFIED } from "@/entities/pattern/catalog/write-skew/verifiedRuns";
import { useLocale } from "@/shared/i18n/locale";
import {
  Diagram,
  Glyph,
  Label,
  Lane,
  Node,
  Packet,
  StepBadge,
  TxLane,
  ValueLabel,
} from "@/shared/sim/diagram";
import { curve, type Point } from "@/shared/sim/geometry";
import { FAINT, INK, MUTED, PAPER, STATE, WIRE, type Tone } from "@/shared/sim/palette";
import {
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  InfoTip,
  SwitchControl,
} from "@/shared/sim/panel";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** One recorded step per second; the stage's +0.5 s button moves half a step. */
const STEP_MS = 1000;
const END_MS = STEP_COUNT * STEP_MS;
const ISOLATIONS: readonly Isolation[] = ["READ COMMITTED", "REPEATABLE READ", "SERIALIZABLE"];
const SCENARIOS: readonly Scenario[] = ["doctors", "booking", "booking-empty"];
const SESSIONS: readonly Session[] = ["T1", "T2"];
const DEFAULT_KEY: RunKey = {
  db: "postgresql",
  scenario: "doctors",
  isolation: "REPEATABLE READ",
  lockingRead: false,
};

type Copy = (typeof COPY)[keyof typeof COPY];

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Positions for one diagram size. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly lane: { x: number; w: number; chip: number; font: number };
  readonly laneY: Record<Session, number>;
  /** Centre x of step `n` (1 to 8; fractional inside a wait). */
  readonly stepX: (n: number) => number;
  readonly badgeR: number;
  readonly verbs: boolean;
  /** Step notes start beside the badge instead of centring on it, clear of its read line. */
  readonly noteBeside: boolean;
  readonly noteY: Record<Session, number>;
  readonly noteSize: number;
  readonly statement: { at: Point; size: number };
  readonly store: Box;
  readonly header: number;
  readonly rowH: number;
  readonly rowGap: number;
  readonly rowFont: number;
  /** Row text columns: name and value x, relative to the store's left edge. */
  readonly cols: { name: number; value: number };
  readonly hop: (session: Session, index: number) => Point[];
  readonly value: { at: Point; size: number; caption: number };
}

function storeHeight(slots: number, header: number, rowH: number, rowGap: number): number {
  return header + slots * (rowH + rowGap) + 8;
}

/** Lanes at the left, the table at the right, the outcome under the table. */
function wideLayout(slots: number): Layout {
  const header = 44;
  const rowH = 34;
  const rowGap = 8;
  const store = { x: 680, y: 56, w: 300, h: storeHeight(slots, header, rowH, rowGap) };
  const laneY = { T1: 100, T2: 228 };
  const storeMid = store.y + store.h / 2;
  const valueY = store.y + store.h + 64;
  return {
    width: 1000,
    // The statement line can sit lower than the outcome when the table is short.
    height: Math.max(valueY + 46, 296 + 13),
    lane: { x: 20, w: 600, chip: 44, font: 14 },
    laneY,
    stepX: (n) => 112 + (n - 1) * 68,
    badgeR: 14,
    verbs: true,
    noteBeside: false,
    noteY: { T1: laneY.T1 + 31, T2: laneY.T2 - 31 },
    noteSize: 12,
    statement: { at: [20, 296], size: 13 },
    store,
    header,
    rowH,
    rowGap,
    rowFont: 14,
    cols: { name: 16, value: 128 },
    hop: (session) => {
      const from: Point = [624, laneY[session]];
      const to: Point = [store.x - 6, storeMid + (session === "T1" ? -14 : 14)];
      return curve(from, [650, from[1]], [650, to[1]], to);
    },
    value: { at: [store.x + store.w / 2, valueY], size: 30, caption: 13 },
  };
}

/** Lanes on top, the table full width under them, the statement line, then the outcome. */
function narrowLayout(slots: number): Layout {
  const header = 38;
  const rowH = 32;
  const rowGap = 6;
  const laneY = { T1: 44, T2: 124 };
  const store = { x: 8, y: 196, w: 384, h: storeHeight(slots, header, rowH, rowGap) };
  const stepX = (n: number) => 70 + (n - 1) * 44;
  // The statement line sits under the table, where no read or write crosses it.
  const statementY = store.y + store.h + 20;
  const valueY = statementY + 52;
  return {
    width: 400,
    height: valueY + 42,
    lane: { x: 8, w: 384, chip: 34, font: 12 },
    laneY,
    stepX,
    badgeR: 12,
    verbs: false,
    noteBeside: true,
    noteY: { T1: laneY.T1 + 25, T2: laneY.T2 - 25 },
    noteSize: 10.5,
    statement: { at: [8, statementY], size: 10.5 },
    store,
    header,
    rowH,
    rowGap,
    rowFont: 13,
    cols: { name: 14, value: 116 },
    hop: (session, index) => {
      const x = stepX(index + 1);
      return [
        [x, laneY[session] + 14],
        [x, store.y - 4],
      ];
    },
    value: { at: [200, valueY], size: 24, caption: 12 },
  };
}

function noteText(note: StepNote, copy: Copy): string {
  switch (note.kind) {
    case "rows":
      return copy.rows(note.rows);
    case "wait":
      return copy.wait;
    case "error":
      return note.code;
    case "skip":
      return copy.skip;
  }
}

function noteTone(note: StepNote): Tone {
  return note.kind === "wait" || note.kind === "error"
    ? "block"
    : note.kind === "skip"
      ? "idle"
      : "on";
}

function outcomeSub(outcome: LiveOutcome, copy: Copy): string {
  switch (outcome.kind) {
    case "serialization":
      return copy.outcomeSub.serialization(outcome.session, outcome.code, outcome.afterWait);
    case "deadlock":
      return copy.outcomeSub.deadlock(outcome.session, outcome.code);
    case "blocked":
      return copy.outcomeSub.blocked(outcome.session, outcome.done);
    default:
      return copy.outcomeSub[outcome.kind];
  }
}

const STATUS_TONE = { fail: "fail", block: "block", on: "ok", idle: "ok", probe: "probe" } as const;

export function WriteSkewDemo() {
  const copy = COPY[useLocale()];
  const [key, setKey] = useState<RunKey>(DEFAULT_KEY);
  // Simulated time in ms; one recorded step per STEP_MS, held at the end.
  const [elapsed, setElapsed] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const run = findRun(VERIFIED, key);
  const cursor = Math.min(STEP_COUNT, Math.floor(elapsed / STEP_MS));
  const progress = cursor >= STEP_COUNT ? 1 : (elapsed % STEP_MS) / STEP_MS;
  const outcome = liveOutcome(run, cursor);
  const tone = outcomeTone(outcome);
  const status: StageStatus = {
    text: copy.status.step(cursor, STEP_COUNT),
    tone: STATUS_TONE[tone],
  };

  // Steps are discrete: frame time accumulates until it crosses the next step.
  useStageClock((ms) => setElapsed((value) => Math.min(END_MS, value + ms)), elapsed, status);

  /** Every control picks another recorded run, so it starts from step 0. */
  const restart = (change: Partial<RunKey>) => {
    setKey((current) => ({ ...current, ...change }));
    setElapsed(0);
  };

  const L = narrow ? narrowLayout(storeSlots(key.scenario)) : wideLayout(storeSlots(key.scenario));
  const pg = VERIFIED.versions.postgresql?.image ?? "";
  const mysql = VERIFIED.versions.mysql?.image ?? "";

  return (
    <section aria-label={copy.title} className="grid w-full gap-5 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1100px]" data-outcome={outcome.kind}>
        <Diagram width={L.width} height={L.height} title={copy.title}>
          <RunDiagram run={run} cursor={cursor} progress={progress} layout={L} copy={copy} />
          <ValueLabel
            x={L.value.at[0]}
            y={L.value.at[1]}
            size={L.value.size}
            captionSize={L.value.caption}
            caption={copy.outcome}
            value={copy.outcomes[outcome.kind]}
            sub={outcomeSub(outcome, copy) || undefined}
            tone={tone}
            subTone={tone === "idle" ? undefined : tone}
          />
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0,1fr) minmax(0,1.8fr) minmax(0,1fr)">
            <ControlColumn title={copy.databaseTitle} restarts>
              <ChoiceControl<Database>
                label={copy.database}
                param={key.db === "postgresql" ? pg : mysql}
                value={key.db}
                options={(["postgresql", "mysql"] as const).map((db) => ({
                  value: db,
                  label: copy.databases[db],
                }))}
                onChange={(db) => restart({ db })}
              />
            </ControlColumn>
            <ControlColumn title={copy.transactionTitle} restarts>
              <ChoiceControl<Isolation>
                label={copy.isolation}
                param={
                  key.db === "postgresql"
                    ? "default_transaction_isolation"
                    : "transaction_isolation"
                }
                tip={copy.isolationTip}
                value={key.isolation}
                options={ISOLATIONS.map((isolation) => ({
                  value: isolation,
                  label: <span className="font-mono text-[11px]">{isolation}</span>,
                }))}
                onChange={(isolation) => restart({ isolation })}
              />
              <SwitchControl
                label={copy.lockingRead}
                spec="SELECT … FOR UPDATE"
                tip={copy.lockingTip}
                checked={key.lockingRead}
                onChange={(lockingRead) => restart({ lockingRead })}
              />
            </ControlColumn>
            <ControlColumn title={copy.exampleTitle} restarts>
              <ChoiceControl<Scenario>
                label={copy.scenario}
                param={copy.rule[key.scenario]}
                tip={copy.scenarioTip[key.scenario]}
                value={key.scenario}
                options={SCENARIOS.map((scenario) => ({
                  value: scenario,
                  label: copy.scenarios[scenario],
                }))}
                onChange={(scenario) => restart({ scenario })}
              />
            </ControlColumn>
          </ControlColumns>
          <p className="mt-5 inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
            {copy.recorded(VERIFIED.date, pg, mysql)}
            <InfoTip text={copy.recordedTip} />
          </p>
        </div>
      </div>
    </section>
  );
}

/** Lanes, badges, hops and the table for one recorded run after `cursor` steps. */
function RunDiagram({
  run,
  cursor,
  progress,
  layout: L,
  copy,
}: {
  readonly run: RecordedRun;
  readonly cursor: number;
  readonly progress: number;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const store = storeAt(run, cursor);
  const hops = activeHops(run, cursor);
  const spans = waitSpans(run, cursor, progress);
  const current = run.steps[cursor - 1];
  const currentView = current ? stepView(current, cursor - 1, cursor) : null;
  const scenario = run.scenario as Scenario;

  return (
    <g>
      {/* Lanes and lock waits */}
      {SESSIONS.map((session) => (
        <TxLane
          key={session}
          x={L.lane.x}
          y={L.laneY[session]}
          w={L.lane.w}
          label={session}
          chipWidth={L.lane.chip}
          fontSize={L.lane.font}
          tone={sessionTone(run, session, cursor)}
        />
      ))}
      {spans.map((span) => (
        <Lane
          key={`${span.session}-${span.from}`}
          points={[
            [L.stepX(span.from), L.laneY[span.session]],
            [L.stepX(span.to), L.laneY[span.session]],
          ]}
          tone="block"
          weight={5}
          dashed={span.open}
          arrow={false}
        />
      ))}

      {/* Reads and writes reaching the table */}
      {hops.map((hop) => {
        const points = L.hop(hop.session, hop.index);
        const path = hop.direction === "from-store" ? [...points].reverse() : points;
        const hopTone: Tone = hop.waiting || hop.failed ? "block" : "on";
        return (
          <g key={hop.index}>
            <Lane points={path} tone={hopTone} weight={1.8} dashed={hop.waiting} />
            {hop.waiting ? (
              <Packet points={points} t={0.92} tone="block" r={L.badgeR * 0.45} />
            ) : hop.failed || progress >= 1 ? null : (
              <Packet points={path} t={Math.min(1, progress * 1.6)} r={L.badgeR * 0.45} />
            )}
          </g>
        );
      })}

      {/* Steps in time order */}
      {run.steps.map((step, index) => {
        const session = step.session as Session;
        const view = stepView(step, index, cursor);
        const note = stepNote(step, view);
        const x = L.stepX(index + 1);
        const y = L.laneY[session];
        const isCurrent = index + 1 === cursor;
        return (
          <g key={index}>
            {isCurrent ? (
              <circle cx={x} cy={y} r={L.badgeR + 4} fill="none" stroke={INK} strokeWidth={1.4} />
            ) : null}
            <StepBadge
              x={x}
              y={y}
              n={index + 1}
              r={L.badgeR}
              tone={stepTone(view)}
              label={L.verbs ? stepVerb(step) : undefined}
              labelAt={session === "T1" ? "above" : "below"}
            />
            {note ? (
              <Label
                x={L.noteBeside ? x + 5 : x}
                y={L.noteY[session]}
                anchor={L.noteBeside ? "start" : "middle"}
                size={L.noteSize}
                weight={500}
                tone={noteTone(note)}
                mono
              >
                {noteText(note, copy)}
              </Label>
            ) : null}
          </g>
        );
      })}

      {/* The statement just issued */}
      {current && currentView ? (
        <Label
          x={L.statement.at[0]}
          y={L.statement.at[1]}
          size={L.statement.size}
          anchor="start"
          tone={stepTone(currentView)}
          mono
        >
          {`${cursor}  ${current.session}  ${shortStatement(current)}`}
        </Label>
      ) : null}

      {/* The table and the rule */}
      <Table store={store} scenario={scenario} layout={L} copy={copy} />
    </g>
  );
}

function sessionTone(run: RecordedRun, session: Session, cursor: number): Tone | undefined {
  const waiting = run.steps.some(
    (step, index) => step.session === session && stepView(step, index, cursor).kind === "waiting",
  );
  const failed = run.steps.some(
    (step, index) => step.session === session && stepView(step, index, cursor).kind === "failed",
  );
  return waiting || failed ? "block" : undefined;
}

function Table({
  store,
  scenario,
  layout: L,
  copy,
}: {
  readonly store: ReturnType<typeof storeAt>;
  readonly scenario: Scenario;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const { x, y, w, h } = L.store;
  const headerY = y + L.header / 2 + 2;
  return (
    <g>
      <Node
        x={x + w / 2}
        y={y + h / 2}
        w={w}
        h={h}
        radius={10}
        role="store"
        tone={store.violated ? "fail" : undefined}
      />
      <Glyph kind="database" x={x + 20} y={headerY} scale={0.62} />
      <text
        x={x + 36}
        y={headerY}
        fontSize={L.rowFont + 1}
        fontWeight={700}
        dominantBaseline="middle"
        fill={INK}
        className="font-mono"
      >
        {copy.table[scenario]}
        <tspan fontSize={L.rowFont - 2} fontWeight={400} fill={MUTED} dx={8}>
          {copy.tableSub[scenario]}
        </tspan>
      </text>
      <Label
        x={x + w - 12}
        y={headerY}
        anchor="end"
        size={L.rowFont - 1}
        weight={600}
        tone={store.violated ? "fail" : "idle"}
        mono
      >
        {copy.rule[scenario]}
      </Label>
      {store.rows.map((row, index) => (
        <TableRow
          key={row.id}
          row={row}
          box={{
            x: x + 10,
            y: y + L.header + index * (L.rowH + L.rowGap),
            w: w - 20,
            h: L.rowH,
          }}
          layout={L}
          copy={copy}
        />
      ))}
    </g>
  );
}

function TableRow({
  row,
  box,
  layout: L,
  copy,
}: {
  readonly row: RowView;
  readonly box: Box;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const state = row.tone === "fail" || row.tone === "block" ? STATE[row.tone] : null;
  const mid = box.y + box.h / 2;
  const text = row.tone === "idle" ? FAINT : INK;
  return (
    <g data-row={row.id} data-tone={row.tone}>
      <rect
        x={box.x}
        y={box.y}
        width={box.w}
        height={box.h}
        rx={6}
        fill={state ? state.soft : PAPER}
        stroke={state ? state.strong : row.pending ? INK : WIRE}
        strokeWidth={state ? 1.8 : 1.2}
        strokeDasharray={row.pending || row.gap ? "5 4" : undefined}
      />
      <text
        x={box.x + L.cols.name}
        y={mid}
        fontSize={L.rowFont}
        fontWeight={600}
        dominantBaseline="middle"
        fill={row.gap ? FAINT : state ? state.ink : text}
        className="font-mono"
      >
        {row.name}
      </text>
      <text
        x={box.x + L.cols.value}
        y={mid}
        fontSize={L.rowFont}
        dominantBaseline="middle"
        fill={state ? state.ink : text}
        className="font-mono"
      >
        {row.gap ? copy.gap : row.value}
      </text>
      {row.pending ? (
        <text
          x={box.x + box.w - 10}
          y={mid}
          fontSize={L.rowFont - 3}
          textAnchor="end"
          dominantBaseline="middle"
          fill={MUTED}
          className="font-mono"
        >
          {copy.uncommitted(row.pending)}
        </text>
      ) : null}
    </g>
  );
}
