import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

import { ANOMALY_ENTRY, COPY } from "@/entities/pattern/catalog/isolation-levels/copy";
import {
  LEVEL_LINES,
  narrowLayout,
  outlineOf,
  wideLayout,
  wrapText,
  type Box,
  type Layout,
} from "@/entities/pattern/catalog/isolation-levels/layout";
import type { RecordedRun } from "@/entities/pattern/catalog/isolation-levels/replay";
import {
  ANOMALIES,
  DATABASES,
  ISOLATION_LEVELS,
  runFor,
  type Anomaly,
  type Database,
  type IsolationLevel,
  type SimulationParams,
} from "@/entities/pattern/catalog/isolation-levels/simulation";
import {
  ansiAllows,
  cellOf,
  evidenceOf,
  liveOutcome,
  outcomeTone,
  RUN_TONE,
  sessionBlocked,
  SESSIONS,
  shortStatement,
  shownView,
  stepNote,
  stepTone,
  stepVerb,
  waitSpans,
  type Cell,
  type LiveOutcome,
  type StepNote,
} from "@/entities/pattern/catalog/isolation-levels/stage";
import { VERIFIED } from "@/entities/pattern/catalog/isolation-levels/verifiedRuns";
import { useLocale } from "@/shared/i18n/locale";
import {
  Diagram,
  Glyph,
  Label,
  Lane,
  Node,
  StepBadge,
  TxLane,
  ValueLabel,
} from "@/shared/sim/diagram";
import {
  FAINT,
  INK,
  MUTED,
  PAPER,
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
const DEFAULT_KEY: SimulationParams = {
  db: "postgresql",
  transactionIsolation: "REPEATABLE READ",
  anomaly: "lost-update",
};

type Copy = (typeof COPY)[keyof typeof COPY];

/** Every cell of the table, from the recorded runs. */
const CELLS = Object.fromEntries(
  DATABASES.map((db) => [
    db,
    Object.fromEntries(
      ISOLATION_LEVELS.map((level) => [
        level,
        Object.fromEntries(
          ANOMALIES.map(({ id }) => [
            id,
            cellOf(runFor({ db, transactionIsolation: level, anomaly: id })),
          ]),
        ),
      ]),
    ),
  ]),
) as Record<Database, Record<IsolationLevel, Record<Anomaly, Cell>>>;

const STATUS_TONE = { fail: "fail", block: "block", on: "ok", idle: "ok", probe: "probe" } as const;

/** The engine and exact version a run was recorded on, e.g. "PostgreSQL 17.12". */
function engineName(db: Database): string {
  const image = VERIFIED.versions[db]?.image ?? "";
  const version = image.split(":")[1] ?? "";
  return `${db === "postgresql" ? "PostgreSQL" : "MySQL"} ${version}`;
}

function cellText(cell: Cell, copy: Copy): string {
  if (cell.code) return cell.code;
  return copy.cells[
    cell.outcome === "anomaly" ? "anomaly" : cell.outcome === "hidden" ? "hidden" : "waited"
  ];
}

function valueText(outcome: LiveOutcome, copy: Copy): string {
  return outcome.kind === "error" ? `ERROR ${outcome.code}` : copy.outcomes[outcome.kind];
}

function outcomeSub(outcome: LiveOutcome, run: RecordedRun, copy: Copy): string {
  switch (outcome.kind) {
    case "running":
      return "";
    case "waiting":
      return copy.outcomeSub.waiting(outcome.session);
    case "error":
      return copy.outcomeSub.error(outcome.session, outcome.deadlock, outcome.afterWait);
    default: {
      const evidence = evidenceOf(run);
      if (evidence.kind === "state") return copy.outcomeSub.state(evidence.commits, evidence.state);
      const values = evidence.reads
        .map((read) => {
          const value = evidence.rows ? copy.notes.rows(read.value) : read.value;
          return read.key ? `${read.key} ${value}` : value;
        })
        .join(", ");
      return copy.outcomeSub.reads(evidence.session, values);
    }
  }
}

function noteText(note: StepNote, copy: Copy): string {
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

/** The largest font size up to `max` at which a mono `text` fits in `room` (Hangul is full width). */
function fitSize(text: string, max: number, room: number): number {
  let ems = 0;
  for (const char of text) ems += /[가-힯]/u.test(char) ? 1 : 0.6;
  return Math.min(max, Math.floor(room / ems));
}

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

export function IsolationLevelsDemo() {
  const copy = COPY[useLocale()];
  const [key, setKey] = useState<SimulationParams>(DEFAULT_KEY);
  // Simulated time in ms; one recorded step per STEP_MS, held at the end.
  const [elapsed, setElapsed] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const run = runFor(key);
  const stepCount = run.steps.length;
  const endMs = stepCount * STEP_MS;
  const cursor = Math.min(stepCount, Math.floor(elapsed / STEP_MS));
  const progress = cursor >= stepCount ? 1 : (elapsed % STEP_MS) / STEP_MS;
  const outcome = liveOutcome(run, cursor);
  const tone = outcomeTone(outcome);
  const status: StageStatus = {
    text: copy.status.step(cursor, stepCount),
    tone: STATUS_TONE[tone],
  };

  // Steps are discrete: frame time accumulates until it crosses the next step.
  useStageClock((ms) => setElapsed((value) => Math.min(endMs, value + ms)), elapsed, status);

  /** Every control picks another recorded run, so it starts from step 0. */
  const restart = (change: Partial<SimulationParams>) => {
    setKey((current) => ({ ...current, ...change }));
    setElapsed(0);
  };

  /** How the run would end with one part of the key changed, for the option dots. */
  const endOf = (change: Partial<SimulationParams>) => {
    const next = { ...key, ...change };
    const cell = CELLS[next.db][next.transactionIsolation][next.anomaly];
    return { tone: RUN_TONE[cell.outcome], title: cellText(cell, copy) };
  };

  const L = narrow ? narrowLayout() : wideLayout();
  const pg = VERIFIED.versions.postgresql?.image ?? "";
  const mysql = VERIFIED.versions.mysql?.image ?? "";
  const value = valueText(outcome, copy);
  const valueSize = fitSize(value, L.value.size, L.value.room);
  const sub = outcomeSub(outcome, run, copy);
  const done = cursor >= stepCount;
  const entry = ANOMALY_ENTRY[key.anomaly];

  return (
    <section aria-label={copy.title} className="grid w-full gap-5 text-slate-900">
      <div
        ref={diagramRef}
        className="mx-auto w-full max-w-[1100px]"
        data-outcome={outcome.kind}
        data-run={`${key.db} ${key.transactionIsolation} ${key.anomaly}`}
      >
        <Diagram width={L.width} height={L.height} title={copy.title}>
          <RunDiagram run={run} cursor={cursor} progress={progress} layout={L} copy={copy} />
          {L.server ? <Server box={L.server} db={key.db} level={key.transactionIsolation} /> : null}
          <ValueLabel
            x={L.value.at[0]}
            y={L.value.at[1]}
            size={valueSize}
            captionSize={L.value.caption}
            caption={copy.anomalies[key.anomaly]}
            value={value}
            sub={sub || undefined}
            tone={tone}
            subTone={tone === "idle" || tone === "on" ? undefined : tone}
          />
          {done ? (
            <Label
              x={L.value.at[0]}
              y={L.value.at[1] + valueSize * 0.62 + L.value.caption * 2.1}
              size={L.value.caption - 2}
              mono
            >
              {copy.observed(engineName(key.db))}
            </Label>
          ) : null}
          <Matrix layout={L} copy={copy} selected={key} onSelect={restart} />
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0,0.9fr) minmax(0,1.5fr) minmax(0,1.9fr)">
            <ControlColumn title={copy.databaseTitle} restarts>
              <ChoiceControl<Database>
                label={copy.database}
                param={key.db === "postgresql" ? pg : mysql}
                value={key.db}
                options={DATABASES.map((db) => {
                  const end = endOf({ db });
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
              <ChoiceControl<IsolationLevel>
                label={copy.isolation}
                param={
                  key.db === "postgresql"
                    ? "default_transaction_isolation"
                    : "transaction_isolation"
                }
                tip={copy.isolationTip}
                value={key.transactionIsolation}
                options={ISOLATION_LEVELS.map((level) => {
                  const end = endOf({ transactionIsolation: level });
                  return {
                    value: level,
                    label: (
                      <OptionLabel tone={end.tone} title={end.title} mono>
                        {level}
                      </OptionLabel>
                    ),
                  };
                })}
                onChange={(level) => restart({ transactionIsolation: level })}
              />
            </ControlColumn>
            <ControlColumn title={copy.anomalyTitle} restarts>
              <ChoiceControl<Anomaly>
                label={copy.anomaly}
                param={ANOMALIES.find((item) => item.id === key.anomaly)?.berenson}
                tip={copy.history[key.anomaly]}
                value={key.anomaly}
                options={ANOMALIES.map(({ id }) => {
                  const end = endOf({ anomaly: id });
                  return {
                    value: id,
                    label: (
                      <OptionLabel tone={end.tone} title={end.title}>
                        {copy.anomalies[id]}
                      </OptionLabel>
                    ),
                  };
                })}
                onChange={(anomaly) => restart({ anomaly })}
              />
              {entry ? (
                <Link
                  to={`/concepts/${entry}`}
                  className="justify-self-start text-[12px] text-slate-500 underline decoration-slate-300 underline-offset-2 hover:text-slate-900"
                >
                  {copy.entryLink(copy.entries[entry] ?? entry)}
                </Link>
              ) : null}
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

/** The error as the client printed it, up to the hint after the semicolon. */
function errorLine(code: string, sqlstate: string, message: string): string {
  const text = message.split(";")[0] ?? message;
  return code ? `ERROR ${code} (${sqlstate}): ${text}` : `ERROR ${sqlstate}: ${text}`;
}

/**
 * The verb over or under a badge, coloured like the badge. Drawn here rather than through the
 * badge's own label so it clears the ring around the current step.
 */
function verbColor(tone: Tone): string {
  if (tone === "idle") return FAINT;
  return tone === "on" ? INK : toneInk(tone);
}

/** Lanes, waits, badges, the statement just issued and the error for one run after `cursor` steps. */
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
  const spans = waitSpans(run, cursor, progress);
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
  const { at, size, line, chars } = L.statement;
  const lines = current ? wrapText(shortStatement(current), chars - prefix.length) : [];
  const errorLines = failure
    ? wrapText(errorLine(failure.errorCode, failure.sqlstate, failure.message), chars)
    : [];
  const statementTone: Tone | null =
    current && currentView ? (currentView.kind === "pending" ? null : stepTone(currentView)) : null;

  return (
    <g>
      {SESSIONS.map((session) => (
        <TxLane
          key={session}
          x={L.lane.x}
          y={L.laneY[session]}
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
            [L.stepX(span.from), L.laneY[span.session]],
            [L.stepX(span.to), L.laneY[span.session]],
          ]}
          tone="block"
          weight={5}
          dashed={span.open}
          arrow={false}
        />
      ))}

      {run.steps.map((step, index) => {
        const session = step.session as "T1" | "T2";
        const view = shownView(run, index, cursor);
        const note = stepNote(run.scenario, step, view);
        const x = L.stepX(index + 1);
        const y = L.laneY[session];
        const badgeTone = stepTone(view);
        return (
          <g key={index}>
            {index + 1 === cursor ? (
              <circle cx={x} cy={y} r={L.badgeR + 4} fill="none" stroke={INK} strokeWidth={1.4} />
            ) : null}
            <StepBadge x={x} y={y} n={index + 1} r={L.badgeR} tone={badgeTone} />
            {L.verbs ? (
              <text
                x={x}
                y={L.verbs.y[session]}
                fontSize={L.verbs.size}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={verbColor(badgeTone)}
              >
                {stepVerb(step)}
              </text>
            ) : null}
            {note ? (
              <Label
                x={x}
                y={L.noteY[session]}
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

      {lines.map((text, index) => (
        <text
          key={`s${index}`}
          x={at[0] + (index > 0 ? prefix.length * size * 0.6 : 0)}
          y={at[1] + index * line}
          fontSize={size}
          dominantBaseline="middle"
          fill={statementTone ? toneInk(statementTone) : MUTED}
          className="font-mono"
          xmlSpace="preserve"
        >
          {index === 0 ? `${prefix}${text}` : text}
        </text>
      ))}
      {errorLines.map((text, index) => (
        <Label
          key={`e${index}`}
          x={at[0]}
          y={at[1] + (lines.length + index) * line}
          size={size}
          anchor="start"
          tone="block"
          mono
        >
          {text}
        </Label>
      ))}
    </g>
  );
}

/** The server the run replays: engine and version, and the level both transactions began with. */
function Server({
  box,
  db,
  level,
}: {
  readonly box: Box;
  readonly db: Database;
  readonly level: IsolationLevel;
}) {
  const mid = box.y + box.h / 2;
  return (
    <g>
      <Node x={box.x + box.w / 2} y={mid} w={box.w} h={box.h} radius={10} role="store" />
      <Glyph kind="database" x={box.x + 24} y={mid} scale={0.7} />
      <text
        x={box.x + 46}
        y={mid - 8}
        fontSize={14}
        fontWeight={700}
        dominantBaseline="middle"
        fill={INK}
      >
        {engineName(db)}
      </text>
      <text
        x={box.x + 46}
        y={mid + 10}
        fontSize={11}
        dominantBaseline="middle"
        fill={MUTED}
        className="font-mono"
      >
        {level}
      </text>
    </g>
  );
}

const ENGINE_TAG: Record<Database, string> = { postgresql: "PG", mysql: "MySQL" };

/**
 * The outcome of every recorded run on both engines: one pair of cells per level and anomaly.
 * The dashed outline marks where ANSI SQL-92 lets the anomaly happen; cells inside it that are
 * not red show an engine preventing more than the standard asks.
 */
function Matrix({
  layout: L,
  copy,
  selected,
  onSelect,
}: {
  readonly layout: Layout;
  readonly copy: Copy;
  readonly selected: SimulationParams;
  readonly onSelect: (key: SimulationParams) => void;
}) {
  const M = L.matrix;
  const outline = outlineOf(M, (level, anomaly) => ansiAllows(anomaly, level) === true, M.inset);
  const head = (active: boolean) => ({
    fill: active ? INK : MUTED,
    fontWeight: active ? 700 : 500,
  });
  const firstLevel = ISOLATION_LEVELS[0] ?? "READ UNCOMMITTED";
  const firstAnomaly = ANOMALIES[0]?.id ?? "dirty-write";

  return (
    <g data-part="matrix">
      {/* Observed on, in the corner */}
      {[
        copy.observedOn,
        VERIFIED.versions.postgresql?.image ?? "",
        VERIFIED.versions.mysql?.image ?? "",
      ].map((text, index) => (
        <text
          key={index}
          x={M.observed.x}
          y={M.observed.y + index * M.observed.line}
          fontSize={M.observed.size}
          dominantBaseline="middle"
          fill={index === 0 ? MUTED : FAINT}
          className={index === 0 ? undefined : "font-mono"}
        >
          {text}
        </text>
      ))}

      {/* Column heads and engine tags */}
      {M.levelsDown
        ? ANOMALIES.map(({ id, berenson }) => {
            const box = M.pair(firstLevel, id);
            const cx = box.x + box.w / 2;
            return (
              <g key={id}>
                <title>{`${copy.anomalies[id]} (${berenson})`}</title>
                {copy.anomalyLines[id].map((text, index) => (
                  <text
                    key={index}
                    x={cx}
                    y={M.colHead.y + index * M.colHead.line}
                    fontSize={M.colHead.size}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    {...head(id === selected.anomaly)}
                  >
                    {text}
                  </text>
                ))}
              </g>
            );
          })
        : ISOLATION_LEVELS.map((level) => {
            const box = M.pair(level, firstAnomaly);
            const cx = box.x + box.w / 2;
            return LEVEL_LINES[level].map((text, index) => (
              <text
                key={`${level}${index}`}
                x={cx}
                y={M.colHead.y + index * M.colHead.line}
                fontSize={M.colHead.size}
                textAnchor="middle"
                dominantBaseline="middle"
                className="font-mono"
                {...head(level === selected.transactionIsolation)}
              >
                {text}
              </text>
            ));
          })}
      {(M.levelsDown
        ? ANOMALIES.map(({ id }) => [firstLevel, id] as const)
        : ISOLATION_LEVELS.map((level) => [level, firstAnomaly] as const)
      ).flatMap(([level, anomaly]) =>
        DATABASES.map((db) => {
          const cell = M.cell(level, anomaly, db);
          return (
            <text
              key={`${level}${anomaly}${db}`}
              x={cell.x + cell.w / 2}
              y={M.engineTag.y}
              fontSize={M.engineTag.size}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={db === selected.db ? MUTED : FAINT}
              className="font-mono"
            >
              {ENGINE_TAG[db]}
            </text>
          );
        }),
      )}

      {/* Row heads */}
      {M.levelsDown
        ? ISOLATION_LEVELS.map((level) => {
            const box = M.pair(level, firstAnomaly);
            return (
              <text
                key={level}
                x={M.rowHead.x}
                y={box.y + box.h / 2}
                fontSize={M.rowHead.size}
                dominantBaseline="middle"
                className="font-mono"
                {...head(level === selected.transactionIsolation)}
              >
                {level}
              </text>
            );
          })
        : ANOMALIES.map(({ id, berenson }) => {
            const box = M.pair(firstLevel, id);
            return (
              <text
                key={id}
                x={M.rowHead.x}
                y={box.y + box.h / 2}
                fontSize={M.rowHead.size}
                dominantBaseline="middle"
                {...head(id === selected.anomaly)}
              >
                <title>{berenson}</title>
                {copy.anomalies[id]}
              </text>
            );
          })}

      {/* Cells */}
      {ISOLATION_LEVELS.flatMap((level) =>
        ANOMALIES.flatMap(({ id }) =>
          DATABASES.map((db) => {
            const cell = CELLS[db][level][id];
            const box = M.cell(level, id, db);
            const isSelected =
              db === selected.db &&
              level === selected.transactionIsolation &&
              id === selected.anomaly;
            return (
              <MatrixCell
                key={`${db}${level}${id}`}
                id={`${db}|${level}|${id}`}
                box={box}
                cell={cell}
                text={cellText(cell, copy)}
                font={M.cellFont}
                selected={isSelected}
                title={`${engineName(db)}, ${level}, ${copy.anomalies[id]}: ${cellText(cell, copy)}`}
                onClick={() => onSelect({ db, transactionIsolation: level, anomaly: id })}
              />
            );
          }),
        ),
      )}

      {/* Where ANSI SQL-92 allows the anomaly */}
      {outline.map(([a, b], index) => (
        <line
          key={index}
          x1={a[0]}
          y1={a[1]}
          x2={b[0]}
          y2={b[1]}
          stroke={MUTED}
          strokeWidth={1.2}
          strokeDasharray="4 3"
          data-part="ansi"
        />
      ))}
      <line
        x1={M.legend.x}
        y1={M.legend.y}
        x2={M.legend.x + 22}
        y2={M.legend.y}
        stroke={MUTED}
        strokeWidth={1.2}
        strokeDasharray="4 3"
      />
      <text
        x={M.legend.x + 30}
        y={M.legend.y}
        fontSize={M.legend.size}
        dominantBaseline="middle"
        fill={MUTED}
      >
        {copy.ansi}
      </text>
    </g>
  );
}

function MatrixCell({
  id,
  box,
  cell,
  text,
  font,
  selected,
  title,
  onClick,
}: {
  readonly id: string;
  readonly box: Box;
  readonly cell: Cell;
  readonly text: string;
  readonly font: number;
  readonly selected: boolean;
  readonly title: string;
  readonly onClick: () => void;
}) {
  const tone = RUN_TONE[cell.outcome];
  const state = tone === "fail" || tone === "block" ? STATE[tone] : null;
  const filled = cell.outcome === "anomaly" || cell.code !== null;
  return (
    <g
      onClick={onClick}
      className="cursor-pointer"
      data-cell={id}
      data-outcome={cell.outcome}
      data-selected={selected || undefined}
    >
      <title>{title}</title>
      <rect
        x={box.x}
        y={box.y}
        width={box.w}
        height={box.h}
        rx={4}
        fill={filled && state ? state.soft : PAPER}
        stroke={selected ? INK : state ? state.strong : WIRE}
        strokeWidth={selected ? 2.2 : state ? 1.3 : 1}
      />
      <text
        x={box.x + box.w / 2}
        y={box.y + box.h / 2 + 0.5}
        fontSize={font}
        fontWeight={cell.outcome === "anomaly" || selected ? 700 : 500}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={state ? state.ink : MUTED}
        className={cell.code ? "font-mono" : undefined}
      >
        {text}
      </text>
    </g>
  );
}
