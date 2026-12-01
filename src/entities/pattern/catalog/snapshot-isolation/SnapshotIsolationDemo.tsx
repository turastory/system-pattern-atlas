import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

import type { RecordedRun } from "@/entities/pattern/catalog/isolation-levels/replay";
import { COPY } from "@/entities/pattern/catalog/snapshot-isolation/copy";
import {
  DEFAULT_PARAMS,
  LEVELS,
  runFor,
  SCENARIOS,
  type Database,
  type Level,
  type Scenario,
  type SimulationParams,
} from "@/entities/pattern/catalog/snapshot-isolation/simulation";
import {
  activeHops,
  anomalyStep,
  endOf,
  liveOutcome,
  outcomeTone,
  sessionBlocked,
  shortStatement,
  shownView,
  snapshotBand,
  stepNote,
  stepTone,
  stepVerb,
  storeAt,
  tableOf,
  waitSpans,
  type ChainVersion,
  type LiveOutcome,
  type Reader,
  type StepNote,
  type StoreView,
} from "@/entities/pattern/catalog/snapshot-isolation/stage";
import { VERIFIED } from "@/entities/pattern/catalog/snapshot-isolation/verifiedRuns";
import {
  findRun as findWriteSkewRun,
  firstError as writeSkewError,
  outcomeOf as writeSkewOutcome,
} from "@/entities/pattern/catalog/write-skew/simulation";
import { VERIFIED as WRITE_SKEW } from "@/entities/pattern/catalog/write-skew/verifiedRuns";
import { patternPath } from "@/entities/pattern/model/pattern";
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
import {
  FAINT,
  GRID,
  INK,
  MUTED,
  PAPER,
  ROLE_FILL,
  STATE,
  toneColor,
  toneInk,
  WIRE,
  type Tone,
} from "@/shared/sim/palette";
import { ChoiceControl, ControlColumn, ControlColumns, InfoTip } from "@/shared/sim/panel";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** One recorded step per second; the stage's +0.5 s button moves half a step. */
const STEP_MS = 1000;
const DATABASES: readonly Database[] = ["postgresql", "mysql"];

type Copy = (typeof COPY)[keyof typeof COPY];

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Positions for one diagram size, one run's session count and row count. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly lane: { x: number; w: number; chip: number; font: number };
  readonly laneY: (slot: number) => number;
  /** Centre x of step `n` (1-based; fractional inside a wait). */
  readonly stepX: (n: number) => number;
  readonly badgeR: number;
  /** Verb over each badge; the narrow stage leaves it out. */
  readonly verbs: boolean;
  /** Note offsets under a badge, alternating by step so neighbours never meet. */
  readonly noteDy: readonly [number, number];
  readonly noteSize: number;
  /** The statement just issued; a narrow stage breaks it before WHERE. */
  readonly statement: { at: Point; size: number; line: number; wrap: boolean; chars: number };
  readonly store: Box;
  readonly header: number;
  readonly row: { block: number; label: number; boxW: number; boxH: number; gap: number };
  readonly rowFont: number;
  /** Reads and writes as curves from the lane end to the table; null where they would cross text. */
  readonly hop: ((laneY: number, rowY: number) => Point[]) | null;
  /** The outcome value; `room` is the widest it may get, centred on `at`. */
  readonly value: { at: Point; size: number; caption: number; room: number };
}

const ROW = {
  wide: { block: 78, label: 30, boxW: 76, boxH: 46, gap: 10 },
  narrow: { block: 70, label: 30, boxW: 104, boxH: 42, gap: 12 },
};

function storeHeight(header: number, block: number, rows: number): number {
  return header + rows * block + 2;
}

/** Lanes at the left, the table at the right, the outcome under it. */
function wideLayout(lanes: number, rows: number, steps: number): Layout {
  const header = 42;
  const store = { x: 690, y: 30, w: 290, h: storeHeight(header, ROW.wide.block, rows) };
  const laneY = (slot: number) => 64 + slot * 96;
  const spacing = Math.min(68, 520 / (steps - 1));
  const statementY = laneY(Math.max(lanes, 2) - 1) + 78;
  const valueY = store.y + store.h + 64;
  return {
    width: 1000,
    height: Math.max(statementY + 72, valueY + 62),
    lane: { x: 20, w: 630, chip: 44, font: 14 },
    laneY,
    stepX: (n) => 96 + (n - 1) * spacing,
    badgeR: 13,
    verbs: true,
    noteDy: [29, 44],
    noteSize: 12,
    statement: { at: [20, statementY], size: 13, line: 20, wrap: false, chars: 84 },
    store,
    header,
    row: ROW.wide,
    rowFont: 14,
    hop: (from, to) => curve([654, from], [674, from], [670, to], [store.x - 4, to]),
    value: { at: [store.x + store.w / 2, valueY], size: 28, caption: 13, room: 300 },
  };
}

/**
 * The table on top, the lanes under it with two rows of notes, then the statement and the
 * outcome. Hops are left out: a line from a badge up to the table would cross the notes of the
 * lanes above.
 */
function narrowLayout(lanes: number, rows: number, steps: number): Layout {
  const header = 36;
  const store = { x: 8, y: 6, w: 384, h: storeHeight(header, ROW.narrow.block, rows) };
  const top = store.y + store.h + 40;
  const laneY = (slot: number) => top + slot * 68;
  const spacing = Math.min(44, 328 / (steps - 1));
  const statementY = laneY(lanes - 1) + 66;
  const valueY = statementY + 4 * 15 + 46;
  return {
    width: 400,
    height: valueY + 60,
    lane: { x: 8, w: 384, chip: 34, font: 12 },
    laneY,
    stepX: (n) => 58 + (n - 1) * spacing,
    badgeR: 11,
    verbs: false,
    noteDy: [24, 37],
    noteSize: 10,
    statement: { at: [8, statementY], size: 10.5, line: 15, wrap: true, chars: 58 },
    store,
    header,
    row: ROW.narrow,
    rowFont: 13,
    hop: null,
    value: { at: [200, valueY], size: 22, caption: 12, room: 384 },
  };
}

function noteText(note: StepNote, copy: Copy): string {
  switch (note.kind) {
    case "read":
      return copy.notes.read(note.value);
    case "set":
      return copy.notes.set(note.value);
    case "add":
      return copy.notes.add;
    case "wait":
      return copy.notes.wait;
    case "error":
      return note.code;
    case "skip":
      return copy.notes.skip;
  }
}

function noteTone(note: StepNote): Tone {
  switch (note.kind) {
    case "wait":
    case "error":
      return "block";
    case "skip":
      return "idle";
    default:
      return "on";
  }
}

function outcomeSub(outcome: LiveOutcome, copy: Copy): string {
  const sub = copy.outcomeSub;
  switch (outcome.kind) {
    case "running":
      return "";
    case "waiting":
      return sub.waiting(outcome.session);
    case "first-updater":
      return sub.firstUpdater(outcome.session, outcome.code, outcome.afterWait);
    case "serialization":
      return sub.serialization(outcome.session, outcome.code);
    case "deadlock":
      return sub.deadlock(outcome.session, outcome.code);
    case "lost":
      return sub.lost(outcome.state);
    case "non-repeatable":
    case "repeatable":
      return sub.reads(outcome.reads);
    case "read-only":
      return sub.readOnly(outcome.printed, outcome.state);
    case "both":
      return sub.both(outcome.state);
    case "rolled-back":
      return sub.rolledBack(outcome.state);
  }
}

const STATUS_TONE = { fail: "fail", block: "block", on: "ok", idle: "ok", probe: "probe" } as const;

/** An option label with a dot in the tone of the run it would replay. */
function OptionLabel({
  children,
  tone,
  title,
  mono = false,
}: {
  readonly children: ReactNode;
  readonly tone: Tone;
  readonly title: string;
  readonly mono?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 ${mono ? "font-mono text-[11px]" : ""}`}
      title={title}
    >
      {children}
      <span
        aria-hidden="true"
        className="inline-block size-1.5 rounded-full"
        style={{ backgroundColor: toneColor(tone) }}
      />
      <span className="sr-only">{title}</span>
    </span>
  );
}

/** The engine and exact version a run was recorded on, e.g. "PostgreSQL 17.12". */
function engineName(db: Database): string {
  const version = (VERIFIED.versions[db]?.image ?? "").split(":")[1] ?? "";
  return `${db === "postgresql" ? "PostgreSQL" : "MySQL"} ${version}`;
}

/** Width of a mono `text` at `size` (Hangul is full width). */
function monoWidth(text: string, size: number): number {
  let ems = 0;
  for (const char of text) ems += /[\uac00-\ud7af]/u.test(char) ? 1 : 0.6;
  return ems * size;
}

/** A centre x that keeps centred text of this width inside the diagram. */
function insideX(x: number, text: string, size: number, width: number): number {
  const half = monoWidth(text, size) / 2 + 2;
  return Math.min(Math.max(x, half), width - half);
}

/** The largest font size up to `max` at which a mono `text` fits in `room` (Hangul is full width). */
function fitSize(text: string, max: number, room: number): number {
  let ems = 0;
  for (const char of text) ems += /[가-힯]/u.test(char) ? 1 : 0.6;
  return Math.min(max, Math.floor(room / ems));
}

/** How a related anomaly ends at this database and level: it happens, a code rejects it, or it waits. */
interface RelatedResult {
  readonly text: string;
  readonly tone: Tone;
}

function lostUpdateResult(params: SimulationParams, copy: Copy): RelatedResult {
  const end = endOf(runFor({ ...params, scenario: "update-conflict-commit" }));
  if (end.kind === "lost") return { text: copy.linkResult.anomaly, tone: "fail" };
  if (end.kind === "first-updater" || end.kind === "deadlock" || end.kind === "serialization")
    return { text: copy.linkResult.rejected(end.code), tone: "block" };
  return { text: copy.linkResult.waited, tone: "block" };
}

/** Write skew's on-call example with plain SELECTs, from the write skew entry's recorded runs. */
function writeSkewResult(params: SimulationParams, copy: Copy): RelatedResult {
  const run = findWriteSkewRun(WRITE_SKEW, {
    db: params.db,
    scenario: "doctors",
    isolation: params.transactionIsolation,
    lockingRead: false,
  });
  const outcome = writeSkewOutcome(run);
  if (outcome === "anomaly") return { text: copy.linkResult.anomaly, tone: "fail" };
  const error = writeSkewError(run);
  if (error)
    return { text: copy.linkResult.rejected(error.errorCode || error.sqlstate), tone: "block" };
  return { text: copy.linkResult.waited, tone: "block" };
}

export function SnapshotIsolationDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState<SimulationParams>(DEFAULT_PARAMS);
  // Simulated time in ms; one recorded step per STEP_MS, held at the end.
  const [elapsed, setElapsed] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const run = runFor(params);
  const stepCount = run.steps.length;
  const cursor = Math.min(stepCount, Math.floor(elapsed / STEP_MS));
  const progress = cursor >= stepCount ? 1 : (elapsed % STEP_MS) / STEP_MS;
  const outcome = liveOutcome(run, cursor);
  const tone = outcomeTone(outcome);
  const status: StageStatus = {
    text: copy.status.step(cursor, stepCount),
    tone: STATUS_TONE[tone],
  };

  // Steps are discrete: frame time accumulates until it crosses the next step.
  useStageClock(
    (ms) => setElapsed((value) => Math.min(stepCount * STEP_MS, value + ms)),
    elapsed,
    status,
  );

  /** Every control picks another recorded run, so it starts from step 0. */
  const restart = (change: Partial<SimulationParams>) => {
    setParams((current) => ({ ...current, ...change }));
    setElapsed(0);
  };

  /** How the run would end with one control changed, for the option dots. */
  const endFor = (change: Partial<SimulationParams>) => {
    const end = endOf(runFor({ ...params, ...change }));
    return { tone: outcomeTone(end), title: copy.outcomes[end.kind] };
  };

  const sessions = sessionNames(run);
  const store = storeAt(run, cursor);
  const L = narrow
    ? narrowLayout(sessions.length, store.rows.length, stepCount)
    : wideLayout(sessions.length, store.rows.length, stepCount);
  const pg = VERIFIED.versions.postgresql?.image ?? "";
  const mysql = VERIFIED.versions.mysql?.image ?? "";
  const engine = engineName(params.db);
  const valueSize = fitSize(copy.outcomes[outcome.kind], L.value.size, L.value.room);
  const sub = outcomeSub(outcome, copy);
  const related = [
    { slug: "isolation-levels", result: null },
    { slug: "lost-update", result: lostUpdateResult(params, copy) },
    { slug: "write-skew", result: writeSkewResult(params, copy) },
  ] as const;

  return (
    <section aria-label={copy.title} className="grid w-full gap-5 text-slate-900">
      <div
        ref={diagramRef}
        className="mx-auto w-full max-w-[1100px]"
        data-outcome={outcome.kind}
        data-cursor={cursor}
      >
        <Diagram width={L.width} height={L.height} title={copy.title}>
          <RunDiagram
            run={run}
            sessions={sessions}
            cursor={cursor}
            progress={progress}
            layout={L}
            copy={copy}
            store={store}
          />
          <ValueLabel
            x={L.value.at[0]}
            y={L.value.at[1]}
            size={valueSize}
            captionSize={L.value.caption}
            caption={copy.outcome}
            value={copy.outcomes[outcome.kind]}
            sub={sub || undefined}
            tone={tone}
            subTone={tone === "idle" ? undefined : tone}
          />
          {outcome.kind === "running" ? null : (
            <Label
              x={L.value.at[0]}
              y={L.value.at[1] + valueSize * 0.62 + L.value.caption * 2.4}
              size={L.value.caption - 2}
              mono
            >
              {copy.observed(engine)}
            </Label>
          )}
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0,0.9fr) minmax(0,1.4fr) minmax(0,1.9fr)">
            <ControlColumn title={copy.databaseTitle} restarts>
              <ChoiceControl<Database>
                label={copy.database}
                param={params.db === "postgresql" ? pg : mysql}
                value={params.db}
                options={DATABASES.map((db) => {
                  const end = endFor({ db });
                  return {
                    value: db,
                    label: (
                      <OptionLabel tone={end.tone} title={end.title}>
                        {copy.databases[db]}
                      </OptionLabel>
                    ),
                  };
                })}
                onChange={(db) => restart({ db })}
              />
            </ControlColumn>
            <ControlColumn title={copy.transactionTitle} restarts>
              <ChoiceControl<Level>
                label={copy.isolation}
                param={
                  params.db === "postgresql"
                    ? "default_transaction_isolation"
                    : "transaction_isolation"
                }
                tip={copy.isolationTip}
                value={params.transactionIsolation}
                options={LEVELS.map((level) => {
                  const end = endFor({ transactionIsolation: level });
                  return {
                    value: level,
                    label: (
                      <OptionLabel tone={end.tone} title={end.title} mono>
                        {level}
                      </OptionLabel>
                    ),
                  };
                })}
                onChange={(transactionIsolation) => restart({ transactionIsolation })}
              />
            </ControlColumn>
            <ControlColumn title={copy.historyTitle} restarts>
              <ChoiceControl<Scenario>
                label={copy.scenario}
                tip={copy.scenarioTip[params.scenario]}
                value={params.scenario}
                options={SCENARIOS.map((scenario) => {
                  const end = endFor({ scenario });
                  return {
                    value: scenario,
                    label: (
                      <OptionLabel tone={end.tone} title={end.title}>
                        {copy.scenarios[scenario]}
                      </OptionLabel>
                    ),
                  };
                })}
                onChange={(scenario) => restart({ scenario })}
              />
            </ControlColumn>
          </ControlColumns>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px]">
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
              {copy.recorded(VERIFIED.date, pg, mysql)}
              <InfoTip text={copy.recordedTip} />
            </p>
            <p className="inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-500">
              <span>{copy.related}</span>
              {related.map(({ slug, result }) => {
                const name = copy.links[slug];
                return (
                  <span key={slug} className="inline-flex items-center gap-1.5">
                    <Link
                      to={patternPath({ slug, kind: "concept" })}
                      className="text-slate-800 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-800"
                    >
                      {name}
                    </Link>
                    {result ? (
                      <span
                        className="inline-flex items-center gap-1 font-mono text-[11px]"
                        style={{ color: toneInk(result.tone) }}
                        title={copy.linkTitle(
                          name,
                          engine,
                          params.transactionIsolation,
                          result.text,
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className="inline-block size-1.5 rounded-full"
                          style={{ backgroundColor: toneColor(result.tone) }}
                        />
                        {result.text}
                      </span>
                    ) : null}
                  </span>
                );
              })}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Sessions in name order, so T1 is always the top lane. */
function sessionNames(run: RecordedRun): string[] {
  return [...new Set(run.steps.map((step) => step.session))].sort();
}

/** The statement, broken before WHERE on a narrow stage. */
function statementLines(text: string, wrap: boolean): string[] {
  const at = text.indexOf(" WHERE ");
  if (!wrap || at < 0) return [text];
  return [text.slice(0, at), text.slice(at + 1)];
}

/** The error as the client printed it, wrapped at spaces to `chars` per line. */
function errorLines(code: string, sqlstate: string, message: string, chars: number): string[] {
  const text = message.split(";")[0] ?? message;
  const full = code ? `ERROR ${code} (${sqlstate}): ${text}` : `ERROR ${sqlstate}: ${text}`;
  const lines: string[] = [];
  let line = "";
  for (const word of full.split(" ")) {
    if (line && line.length + 1 + word.length > chars) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

/** The verb over a badge, coloured like the badge. */
function verbColor(tone: Tone): string {
  if (tone === "idle") return FAINT;
  return tone === "on" ? INK : toneInk(tone);
}

/** Lanes, snapshot bands, badges, hops and the table for one recorded run after `cursor` steps. */
function RunDiagram({
  run,
  sessions,
  cursor,
  progress,
  layout: L,
  copy,
  store,
}: {
  readonly run: RecordedRun;
  readonly sessions: readonly string[];
  readonly cursor: number;
  readonly progress: number;
  readonly layout: Layout;
  readonly copy: Copy;
  readonly store: StoreView;
}) {
  const slot = (session: string) => Math.max(0, sessions.indexOf(session));
  const hops = activeHops(run, cursor);
  const spans = waitSpans(run, cursor, progress);
  const redStep = cursor >= run.steps.length ? anomalyStep(run) : null;
  const rowY = (row: string) => {
    const index = store.rows.findIndex((item) => item.name === row);
    return L.store.y + L.header + Math.max(0, index) * L.row.block + L.row.boxH / 2;
  };
  // A step its session can't send yet (blocked on an earlier one) shows the statement it waits on.
  const issued = cursor - 1;
  const blockedOn =
    issued >= 0 && shownView(run, issued, cursor).kind === "pending"
      ? run.steps.findIndex(
          (step, index) =>
            step.session === run.steps[issued]?.session &&
            shownView(run, index, cursor).kind === "waiting",
        )
      : -1;
  const shownIndex = blockedOn >= 0 ? blockedOn : issued;
  const current = run.steps[shownIndex];
  const currentView = current ? shownView(run, shownIndex, cursor) : null;
  const failed = run.steps.findIndex(
    (step, index) => shownView(run, index, cursor).kind === "failed" && step.message,
  );
  const failure = failed >= 0 ? run.steps[failed] : undefined;
  const prefix = current ? `${shownIndex + 1}  ${current.session}  ` : "";
  const lines = current ? statementLines(shortStatement(current), L.statement.wrap) : [];
  const errors = failure
    ? errorLines(failure.errorCode, failure.sqlstate, failure.message, L.statement.chars)
    : [];
  const lastStepX = L.stepX(run.steps.length);

  return (
    <g>
      {/* Snapshot bands: from the step that took the snapshot to the end of the transaction */}
      {sessions.map((session) => {
        const band = snapshotBand(run, session, cursor, store.readView);
        if (!band) return null;
        const y = L.laneY(slot(session));
        const pad = L.badgeR + 5;
        const from = L.stepX(band.from) - pad;
        const to = Math.min(L.stepX(band.to), lastStepX) + pad;
        return (
          <rect
            key={session}
            data-band={session}
            x={from}
            y={y - pad}
            width={to - from}
            height={pad * 2}
            rx={pad}
            fill={ROLE_FILL.store}
            stroke={GRID}
            strokeWidth={1}
          />
        );
      })}

      {/* Lanes and lock waits */}
      {sessions.map((session) => (
        <TxLane
          key={session}
          x={L.lane.x}
          y={L.laneY(slot(session))}
          w={L.lane.w}
          label={session}
          chipWidth={L.lane.chip}
          fontSize={L.lane.font}
          tone={sessionBlocked(run, session, cursor) ? "block" : undefined}
        />
      ))}
      {spans.map((span) => (
        <Lane
          key={`${span.session}-${span.from}`}
          points={[
            [L.stepX(span.from), L.laneY(slot(span.session))],
            [L.stepX(span.to), L.laneY(slot(span.session))],
          ]}
          tone="block"
          weight={5}
          dashed={span.open}
          arrow={false}
        />
      ))}

      {/* Reads and writes reaching the table */}
      {L.hop
        ? hops.map((hop) => {
            const rows = hop.rows.map(rowY);
            const target = rows.reduce((sum, y) => sum + y, 0) / Math.max(1, rows.length);
            const points = L.hop?.(L.laneY(slot(hop.session)), target) ?? [];
            const path = hop.direction === "from-store" ? [...points].reverse() : points;
            const hopTone: Tone = hop.waiting || hop.failed ? "block" : "on";
            return (
              <g key={hop.index} data-hop={hop.index + 1}>
                <Lane points={path} tone={hopTone} weight={1.8} dashed={hop.waiting} />
                {hop.waiting ? (
                  <Packet points={points} t={0.9} tone="block" r={L.badgeR * 0.45} />
                ) : hop.failed || progress >= 1 ? null : (
                  <Packet points={path} t={Math.min(1, progress * 1.6)} r={L.badgeR * 0.45} />
                )}
              </g>
            );
          })
        : null}

      {/* Steps in time order */}
      {run.steps.map((step, index) => {
        const view = shownView(run, index, cursor);
        const note = stepNote(step, view);
        const x = L.stepX(index + 1);
        const y = L.laneY(slot(step.session));
        const isCurrent = index + 1 === cursor;
        const red = redStep === index;
        const badgeTone = stepTone(view);
        return (
          <g key={index}>
            {isCurrent ? (
              <circle cx={x} cy={y} r={L.badgeR + 4} fill="none" stroke={INK} strokeWidth={1.4} />
            ) : null}
            <StepBadge x={x} y={y} n={index + 1} r={L.badgeR} tone={badgeTone} />
            {L.verbs ? (
              <text
                x={x}
                y={y - L.badgeR - 15}
                fontSize={12}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={verbColor(badgeTone)}
              >
                {stepVerb(step)}
              </text>
            ) : null}
            {note ? (
              <Label
                x={insideX(x, noteText(note, copy), L.noteSize, L.width)}
                y={y + L.noteDy[index % 2 === 0 ? 0 : 1]}
                size={L.noteSize}
                weight={red ? 700 : 500}
                tone={red ? "fail" : noteTone(note)}
                mono
              >
                {noteText(note, copy)}
              </Label>
            ) : null}
          </g>
        );
      })}

      {/* The statement just issued, and the error that rolled a transaction back */}
      {current && currentView
        ? lines.map((line, index) => (
            <text
              key={index}
              x={L.statement.at[0] + (index > 0 ? prefix.length * L.statement.size * 0.6 : 0)}
              y={L.statement.at[1] + index * L.statement.line}
              fontSize={L.statement.size}
              dominantBaseline="middle"
              fill={currentView.kind === "pending" ? MUTED : toneInk(stepTone(currentView))}
              className="font-mono"
              xmlSpace="preserve"
            >
              {index === 0 ? `${prefix}${line}` : line}
            </text>
          ))
        : null}
      {errors.map((line, index) => (
        <Label
          key={index}
          x={L.statement.at[0]}
          y={L.statement.at[1] + (lines.length + index) * L.statement.line}
          size={L.statement.size - (L.statement.wrap ? 0.5 : 1)}
          anchor="start"
          tone="block"
          mono
        >
          {line}
        </Label>
      ))}

      <VersionTable run={run} store={store} layout={L} copy={copy} />
    </g>
  );
}

/** The table: every row's versions, oldest first, and the transactions reading each. */
function VersionTable({
  run,
  store,
  layout: L,
  copy,
}: {
  readonly run: RecordedRun;
  readonly store: StoreView;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const { x, y, w, h } = L.store;
  const headerY = y + L.header / 2 + 1;
  const table = tableOf(run);
  const snapshot = store.readView === "transaction";
  const legend = copy.readViews[store.readView];
  const pillW = L.rowFont * 1.9;
  const pillH = L.rowFont * 1.15;
  const legendX = x + w - 12 - legend.length * (/[가-힯]/u.test(legend) ? 11 : 6.6);
  const lost = store.rows.some((row) => row.versions.some((version) => version.mark === "lost"));
  return (
    <g>
      <Node
        x={x + w / 2}
        y={y + h / 2}
        w={w}
        h={h}
        radius={10}
        role="store"
        tone={lost ? "fail" : undefined}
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
        {table.name}
      </text>
      {/* What a reader tag means at this level: a snapshot, the latest commit, or a locking read */}
      <rect
        x={legendX - pillW - 6}
        y={headerY - pillH / 2}
        width={pillW}
        height={pillH}
        rx={pillH / 2}
        fill={snapshot ? ROLE_FILL.store : PAPER}
        stroke={snapshot ? GRID : WIRE}
        strokeWidth={1}
      />
      <text
        x={legendX - pillW / 2 - 6}
        y={headerY + 0.5}
        fontSize={L.rowFont - 3}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={MUTED}
        className="font-mono"
      >
        T
      </text>
      <Label x={legendX} y={headerY} size={L.rowFont - 3} anchor="start">
        {legend}
      </Label>
      {store.rows.map((row, rowIndex) => {
        const top = y + L.header + rowIndex * L.row.block;
        return (
          <g key={row.name} data-row={row.name}>
            <text
              x={x + 14}
              y={top + L.row.boxH / 2}
              fontSize={L.rowFont + 1}
              fontWeight={700}
              dominantBaseline="middle"
              fill={MUTED}
              className="font-mono"
            >
              {row.name}
            </text>
            {row.versions.map((version, index) => {
              const box = {
                x: x + L.row.label + index * (L.row.boxW + L.row.gap),
                y: top,
                w: L.row.boxW,
                h: L.row.boxH,
              };
              const readers = store.readers.filter(
                (reader) => reader.row === row.name && reader.version === index,
              );
              return (
                <VersionBox
                  key={`${version.step}-${version.session ?? "initial"}`}
                  version={version}
                  box={box}
                  readers={readers}
                  snapshot={snapshot}
                  pill={{ w: pillW, h: pillH }}
                  layout={L}
                  copy={copy}
                />
              );
            })}
          </g>
        );
      })}
    </g>
  );
}

const MARK_TONE = { locked: "block", conflict: "block", lost: "fail" } as const;

/** One row version: value, writer, a dashed outline until it commits, then reader tags under it. */
function VersionBox({
  version,
  box,
  readers,
  snapshot,
  pill,
  layout: L,
  copy,
}: {
  readonly version: ChainVersion;
  readonly box: Box;
  readonly readers: readonly Reader[];
  readonly snapshot: boolean;
  readonly pill: { w: number; h: number };
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const state = version.mark ? STATE[MARK_TONE[version.mark]] : null;
  const gone = version.status === "rolled-back";
  const pending = version.status === "uncommitted";
  const ink = gone ? FAINT : state ? state.ink : INK;
  const writer =
    version.session === null
      ? copy.initial
      : gone
        ? `${version.session} ROLLBACK`
        : version.session;
  const pillY = box.y + box.h + 5;
  const pillsW = readers.length * pill.w + (readers.length - 1) * 4;
  return (
    <g data-version={`${version.row}${version.step}`} data-mark={version.mark ?? undefined}>
      <rect
        x={box.x}
        y={box.y}
        width={box.w}
        height={box.h}
        rx={6}
        fill={state && !gone ? state.soft : PAPER}
        stroke={state ? state.strong : gone ? WIRE : pending ? INK : WIRE}
        strokeWidth={state ? 1.8 : 1.2}
        strokeDasharray={pending || gone ? "5 4" : undefined}
      />
      <text
        x={box.x + box.w / 2}
        y={box.y + box.h * 0.38}
        fontSize={L.rowFont + 3}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={ink}
        className="font-mono tabular-nums"
      >
        {version.value}
      </text>
      <text
        x={box.x + box.w / 2}
        y={box.y + box.h * 0.76}
        fontSize={L.rowFont - 4}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={gone ? FAINT : MUTED}
        className="font-mono"
      >
        {writer}
      </text>
      {readers.map(({ session, aborted }, index) => {
        const px = box.x + box.w / 2 - pillsW / 2 + index * (pill.w + 4);
        return (
          <g key={session} data-reader={session}>
            <rect
              x={px}
              y={pillY}
              width={pill.w}
              height={pill.h}
              rx={pill.h / 2}
              fill={aborted ? STATE.block.soft : snapshot ? ROLE_FILL.store : PAPER}
              stroke={aborted ? STATE.block.strong : snapshot ? GRID : WIRE}
              strokeWidth={aborted ? 1.4 : 1}
            />
            <text
              x={px + pill.w / 2}
              y={pillY + pill.h / 2 + 0.5}
              fontSize={L.rowFont - 3}
              fontWeight={700}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={INK}
              className="font-mono"
            >
              {session}
            </text>
          </g>
        );
      })}
    </g>
  );
}
