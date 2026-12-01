import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

import { COPY } from "@/entities/pattern/catalog/pessimistic-locking/copy";
import {
  DATABASES,
  DEFAULT_ISOLATION,
  findRun,
  isolationsFor,
  LOCK_WAIT_LIMIT_MS,
  type Database,
  type Isolation,
  type RecordedRun,
  type RunKey,
  type Scenario,
  type Session,
} from "@/entities/pattern/catalog/pessimistic-locking/simulation";
import {
  errorLines,
  liveOutcome,
  outcomeTone,
  playback,
  runTone,
  sessionBlocked,
  shortStatement,
  statementLines,
  stepNote,
  stepsSent,
  stepTone,
  stepVerb,
  storeAt,
  viewAt,
  waitLimit,
  waitSpans,
  type LiveOutcome,
  type Playback,
  type RowView,
  type StepNote,
  type StoreView,
} from "@/entities/pattern/catalog/pessimistic-locking/stage";
import { VERIFIED } from "@/entities/pattern/catalog/pessimistic-locking/verifiedRuns";
import { findPatternBySlug } from "@/entities/pattern/catalog";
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

const SESSIONS: readonly Session[] = ["T1", "T2"];
const DEFAULT_KEY: RunKey = { db: "postgresql", scenario: "wait", isolation: "READ COMMITTED" };
const ROW_SCENARIOS = ["wait", "nowait", "lock-timeout", "for-share"] as const;
const QUEUE_SCENARIOS = ["queue-for-update", "skip-locked"] as const;
const SCOPE_SCENARIOS = ["scope-no-index", "scope-index"] as const;
/** How long a statement's packet takes to reach the table, in stage ms. */
const HOP_MS = 600;
/** Entries the stage points to instead of re-explaining them; shown once they are published. */
const RELATED = ["lost-update", "optimistic-locking", "deadlock"] as const;

type Copy = (typeof COPY)[keyof typeof COPY];

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Positions for one diagram size and table. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly lane: { x: number; w: number; chip: number; font: number };
  readonly laneY: Record<Session, number>;
  /** The span of the timeline: the first step at `x0`, the last finish at `x1`. */
  readonly time: { x0: number; x1: number };
  readonly badgeR: number;
  /** Verb over T1's badges and under T2's; the narrow stage leaves it out. */
  readonly verbs: boolean;
  readonly verbSize: number;
  readonly noteY: Record<Session, number>;
  readonly noteSize: number;
  /** Waited ms, between the lanes. */
  readonly waitY: number;
  readonly waitSize: number;
  /**
   * Left edge of the waited ms: past the badge (wide), or centred on the whole wait but clear of
   * the statement line rising from the waiting badge (narrow, where T2's lines cross this band).
   */
  readonly waitX: (from: number, end: number, width: number) => number;
  /** The lock wait limit line on T2's lane and its config name under it. */
  readonly limit: { up: number; down: number; labelY: number; size: number };
  readonly statement: { at: Point; size: number; line: number; chars: number };
  readonly store: Box;
  readonly header: number;
  readonly rowH: number;
  readonly rowGap: number;
  readonly rowFont: number;
  /** Row text columns relative to the row's left edge. */
  readonly cols: { id: number; owner: number; value: number; pending: number };
  /** A statement's path to a row (wide) or up to the table from its badge (narrow). */
  readonly hop: (session: Session, x: number, rowY: number) => Point[];
  readonly value: { at: Point; size: number; caption: number; room: number };
}

function storeHeight(header: number, rowH: number, rowGap: number, rows: number): number {
  return header + rows * (rowH + rowGap) + 4;
}

function rowCount(run: RecordedRun): number {
  return run.scenario === "skip-locked" || run.scenario === "queue-for-update" ? 3 : 2;
}

/** Lanes at the left, the table at the right with the outcome under it, the statement below. */
function wideLayout(rows: number): Layout {
  const header = 40;
  const rowH = 42;
  const rowGap = 8;
  const store = { x: 624, y: 34, w: 356, h: storeHeight(header, rowH, rowGap, rows) };
  const laneY = { T1: 84, T2: 212 };
  const valueY = store.y + store.h + 62;
  const statementY = 276;
  return {
    width: 1000,
    height: Math.max(valueY + 58, statementY + 3 * 19 + 14),
    lane: { x: 20, w: 566, chip: 44, font: 14 },
    laneY,
    time: { x0: 96, x1: 562 },
    badgeR: 14,
    verbs: true,
    verbSize: 13.5,
    noteY: { T1: laneY.T1 + 31, T2: laneY.T2 - 31 },
    noteSize: 12,
    waitY: (laneY.T1 + laneY.T2) / 2,
    waitSize: 16,
    waitX: (from) => from + 20,
    limit: { up: 20, down: 20, labelY: laneY.T2 + 47, size: 12 },
    statement: { at: [20, statementY], size: 13, line: 19, chars: 76 },
    store,
    header,
    rowH,
    rowGap,
    rowFont: 14,
    cols: { id: 14, owner: 36, value: 92, pending: 134 },
    hop: (session, _x, rowY) => {
      const from: Point = [589, laneY[session]];
      const to: Point = [store.x - 4, rowY];
      return curve(from, [606, from[1]], [606, to[1]], to);
    },
    value: { at: [store.x + store.w / 2, valueY], size: 28, caption: 13, room: 346 },
  };
}

/**
 * The table on top, the lanes under it with notes under each lane, then the statement and the
 * outcome. Statements run straight up from a badge to the table.
 */
function narrowLayout(rows: number): Layout {
  const header = 34;
  const rowH = 38;
  const rowGap = 6;
  const store = { x: 8, y: 6, w: 384, h: storeHeight(header, rowH, rowGap, rows) };
  const top = store.y + store.h;
  const laneY = { T1: top + 46, T2: top + 120 };
  const statementY = laneY.T2 + 64;
  const valueY = statementY + 3 * 15 + 52;
  return {
    width: 400,
    height: valueY + 60,
    lane: { x: 8, w: 384, chip: 34, font: 12 },
    laneY,
    time: { x0: 62, x1: 378 },
    badgeR: 11,
    verbs: false,
    verbSize: 11,
    noteY: { T1: laneY.T1 + 24, T2: laneY.T2 + 24 },
    noteSize: 10.5,
    waitY: laneY.T1 + 46,
    waitSize: 12,
    waitX: (from, end, width) => Math.max((from + end) / 2 - width / 2, from + 4),
    limit: { up: 16, down: 16, labelY: laneY.T2 + 42, size: 10.5 },
    statement: { at: [8, statementY], size: 10.5, line: 15, chars: 60 },
    store,
    header,
    rowH,
    rowGap,
    rowFont: 13,
    cols: { id: 12, owner: 32, value: 90, pending: 136 },
    hop: (session, x) => [
      [x, laneY[session] - 13],
      [x, top + 3],
    ],
    value: { at: [200, valueY], size: 24, caption: 12, room: 384 },
  };
}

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

function outcomeSub(outcome: LiveOutcome, waitedMs: number, copy: Copy): string {
  switch (outcome.kind) {
    case "running":
      return "";
    case "waiting":
      return copy.outcomeSub.waiting(
        outcome.session,
        outcome.verb,
        outcome.session === "T1" ? "T2" : "T1",
      );
    case "granted":
      return copy.outcomeSub.granted(outcome.rows);
    case "shared":
      return copy.outcomeSub.shared(outcome.laterWaitMs);
    case "waited":
      return copy.outcomeSub.waited(outcome.rows, waitedMs);
    case "skipped-to-next":
      return copy.outcomeSub.skipped(outcome.rows, outcome.laterWaitMs);
    case "nowait-error":
      return copy.outcomeSub.nowait(outcome.code);
    case "timeout":
      return copy.outcomeSub.timeout(outcome.code, waitedMs);
    case "deadlock":
      return copy.outcomeSub.deadlock(outcome.code);
    case "serialization-failure":
      return copy.outcomeSub.serialization(outcome.code, waitedMs);
  }
}

const STATUS_TONE = { fail: "fail", block: "block", on: "ok", idle: "ok", probe: "probe" } as const;

/** An option label with a dot in the tone of the run it would replay. */
function OptionLabel({
  children,
  tone,
  mono = false,
}: {
  readonly children: ReactNode;
  readonly tone: Tone;
  readonly mono?: boolean;
}) {
  return (
    <span className={`inline-flex items-center gap-1.5 ${mono ? "font-mono text-[11px]" : ""}`}>
      {children}
      <span
        aria-hidden="true"
        className="inline-block size-1.5 rounded-full"
        style={{ backgroundColor: toneColor(tone) }}
      />
    </span>
  );
}

/** The run for a database and scenario, keeping the level if it was recorded there. */
function resolveKey(db: Database, scenario: Scenario, isolation: Isolation): RunKey {
  const levels = isolationsFor(VERIFIED, db, scenario);
  const level = levels.includes(isolation)
    ? isolation
    : levels.includes(DEFAULT_ISOLATION[db])
      ? DEFAULT_ISOLATION[db]
      : (levels[0] ?? DEFAULT_ISOLATION[db]);
  return { db, scenario, isolation: level };
}

/** The engine and exact version a run was recorded on, e.g. "MySQL 8.4.13". */
function engineName(db: Database): string {
  const image = VERIFIED.versions[db]?.image ?? "";
  const version = image.split(":")[1] ?? "";
  return `${db === "postgresql" ? "PostgreSQL" : "MySQL"} ${version}`;
}

/** The largest font size up to `max` at which a `text` fits in `room` (Hangul is full width). */
function fitSize(text: string, max: number, room: number): number {
  let ems = 0;
  for (const char of text) ems += /[가-힯]/u.test(char) ? 1 : 0.6;
  return Math.min(max, Math.floor(room / ems));
}

export function PessimisticLockingDemo() {
  const copy = COPY[useLocale()];
  const [key, setKey] = useState<RunKey>(DEFAULT_KEY);
  // Stage time in ms; see `playback` for how it maps to the recorded clock.
  const [elapsed, setElapsed] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const run = findRun(VERIFIED, key);
  const play = playback(run);
  const clock = play.clockAt(elapsed);
  const outcome = liveOutcome(run, clock);
  const tone = outcomeTone(outcome);
  const status: StageStatus = {
    text: copy.status.step(stepsSent(run, clock), run.steps.length),
    tone: STATUS_TONE[tone],
  };

  useStageClock((ms) => setElapsed((value) => Math.min(play.endMs, value + ms)), elapsed, status);

  /** Every control picks another recorded run, so it starts over. */
  const restart = (next: RunKey) => {
    setKey(next);
    setElapsed(0);
  };
  const keyFor = (change: Partial<RunKey>) =>
    resolveKey(
      change.db ?? key.db,
      change.scenario ?? key.scenario,
      change.isolation ?? key.isolation,
    );
  const toneFor = (change: Partial<RunKey>) => runTone(findRun(VERIFIED, keyFor(change)));

  const L = narrow ? narrowLayout(rowCount(run)) : wideLayout(rowCount(run));
  const pg = VERIFIED.versions.postgresql?.image ?? "";
  const mysql = VERIFIED.versions.mysql?.image ?? "";
  const store = storeAt(run, clock);
  const spans = waitSpans(run, clock);
  const waitedMs = spans.at(-1)?.waitedMs ?? 0;
  const valueSize = fitSize(copy.outcomes[outcome.kind], L.value.size, L.value.room);
  const sub = outcomeSub(outcome, waitedMs, copy);
  const limitName =
    key.db === "postgresql" ? "lock_timeout = '1s'" : "innodb_lock_wait_timeout = 1";

  const scenarioControl = (
    label: string,
    scenarios: readonly Scenario[],
    names: Partial<Record<Scenario, string>>,
    param: string | undefined,
    tip: string | undefined,
  ) => (
    <ChoiceControl<Scenario>
      label={label}
      param={param}
      tip={tip}
      value={key.scenario}
      options={scenarios.map((scenario) => ({
        value: scenario,
        label: (
          <OptionLabel tone={toneFor({ scenario })} mono={/^[A-Z ]+$/.test(names[scenario] ?? "")}>
            {names[scenario]}
          </OptionLabel>
        ),
      }))}
      onChange={(scenario) => restart(keyFor({ scenario }))}
    />
  );
  const rowScenario = (ROW_SCENARIOS as readonly Scenario[]).includes(key.scenario)
    ? (key.scenario as (typeof ROW_SCENARIOS)[number])
    : null;
  const queueScenario = (QUEUE_SCENARIOS as readonly Scenario[]).includes(key.scenario)
    ? (key.scenario as (typeof QUEUE_SCENARIOS)[number])
    : null;
  const requestParam: Record<(typeof ROW_SCENARIOS)[number], string> = {
    wait: "SELECT … FOR UPDATE",
    nowait: "FOR UPDATE NOWAIT",
    "lock-timeout": limitName,
    "for-share": "SELECT … FOR SHARE",
  };

  return (
    <section aria-label={copy.title} className="grid w-full gap-5 text-slate-900">
      <div
        ref={diagramRef}
        className="mx-auto w-full max-w-[1100px]"
        data-outcome={outcome.kind}
        data-clock={Math.round(clock)}
      >
        <Diagram width={L.width} height={L.height} title={copy.title}>
          <RunDiagram
            run={run}
            play={play}
            elapsed={elapsed}
            clock={clock}
            layout={L}
            copy={copy}
            store={store}
            limitName={limitName}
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
          {outcome.kind === "running" || outcome.kind === "waiting" ? null : (
            <Label
              x={L.value.at[0]}
              y={L.value.at[1] + valueSize * 0.62 + L.value.caption * 2.4}
              size={L.value.caption - 2}
              mono
            >
              {copy.observed(engineName(key.db))}
            </Label>
          )}
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0,1.2fr) minmax(0,1.3fr) minmax(0,1.3fr)">
            <ControlColumn title={copy.databaseTitle} restarts>
              <ChoiceControl<Database>
                label={copy.database}
                param={key.db === "postgresql" ? pg : mysql}
                value={key.db}
                options={DATABASES.map((db) => ({
                  value: db,
                  label: <OptionLabel tone={toneFor({ db })}>{copy.databases[db]}</OptionLabel>,
                }))}
                onChange={(db) => restart(keyFor({ db }))}
              />
              <ChoiceControl<Isolation>
                label={copy.isolation}
                param={
                  key.db === "postgresql"
                    ? "default_transaction_isolation"
                    : "transaction_isolation"
                }
                tip={copy.isolationTip}
                value={key.isolation}
                options={isolationsFor(VERIFIED, key.db, key.scenario).map((isolation) => ({
                  value: isolation,
                  label: (
                    <OptionLabel tone={toneFor({ isolation })} mono>
                      {isolation}
                    </OptionLabel>
                  ),
                }))}
                onChange={(isolation) => restart(keyFor({ isolation }))}
              />
            </ControlColumn>
            <ControlColumn title={copy.rowTitle} restarts>
              {scenarioControl(
                copy.request,
                ROW_SCENARIOS,
                copy.requests,
                rowScenario ? requestParam[rowScenario] : undefined,
                rowScenario ? copy.requestTip[rowScenario] : undefined,
              )}
            </ControlColumn>
            <ControlColumn title={copy.queueTitle} restarts>
              {scenarioControl(
                copy.queue,
                QUEUE_SCENARIOS,
                copy.queues,
                copy.queueSpec,
                queueScenario ? copy.queueTip[queueScenario] : undefined,
              )}
              {scenarioControl(
                copy.scope,
                SCOPE_SCENARIOS,
                copy.scopes,
                copy.scopeSpec,
                copy.scopeTip,
              )}
            </ControlColumn>
          </ControlColumns>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px]">
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
              {copy.recorded(VERIFIED.date, pg, mysql)}
              <InfoTip text={copy.recordedTip} />
            </p>
            <p className="inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-500">
              <span>{copy.related}</span>
              {RELATED.map((slug) => {
                const entry = findPatternBySlug(slug);
                return entry ? (
                  <Link
                    key={slug}
                    to={patternPath(entry)}
                    className="text-slate-800 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-800"
                  >
                    {copy.links[slug]}
                  </Link>
                ) : null;
              })}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Lanes, badges, waits, statements and the table for one recorded run at `clock`. */
function RunDiagram({
  run,
  play,
  elapsed,
  clock,
  layout: L,
  copy,
  store,
  limitName,
}: {
  readonly run: RecordedRun;
  readonly play: Playback;
  readonly elapsed: number;
  readonly clock: number;
  readonly layout: Layout;
  readonly copy: Copy;
  readonly store: StoreView;
  readonly limitName: string;
}) {
  const first = play.issueAt[0] ?? 0;
  const xAt = (stageMs: number) =>
    L.time.x0 + ((stageMs - first) / (play.endMs - first)) * (L.time.x1 - L.time.x0);
  const xClock = (ms: number) => xAt(play.stageAt(ms));
  const spans = waitSpans(run, clock);
  const limit = waitLimit(run, LOCK_WAIT_LIMIT_MS);
  const rowY = (index: number) => L.store.y + L.header + index * (L.rowH + L.rowGap) + L.rowH / 2;

  // The statement shown: the newest one sent, or the one its session still waits on.
  const sent = run.steps.map((_, index) => viewAt(run, index, clock));
  const latest = sent.findLastIndex((view) => view.kind !== "pending");
  const waiting = sent.findIndex((view) => view.kind === "waiting");
  const shownIndex = waiting >= 0 ? waiting : latest;
  const current = run.steps[shownIndex];
  const currentView = sent[shownIndex];
  const failedIndex = sent.findLastIndex((view) => view.kind === "failed");
  const failure = failedIndex >= 0 ? run.steps[failedIndex] : undefined;
  const prefix = current ? `${shownIndex + 1}  ${current.session}  ` : "";
  const indent = " ".repeat(prefix.length);
  const lines = current
    ? statementLines(shortStatement(current), L.statement.chars - prefix.length)
    : [];
  const errors = failure ? errorLines(failure, L.statement.chars) : [];

  return (
    <g>
      {/* Lanes, lock waits and the wait limit */}
      {SESSIONS.map((session) => (
        <TxLane
          key={session}
          x={L.lane.x}
          y={L.laneY[session]}
          w={L.lane.w}
          label={session}
          chipWidth={L.lane.chip}
          fontSize={L.lane.font}
          tone={sessionBlocked(run, session, clock) ? "block" : undefined}
        />
      ))}
      {limit ? (
        <g data-limit>
          <path
            d={`M${xClock(limit.at)} ${L.laneY[limit.session] - L.limit.up}V${L.laneY[limit.session] + L.limit.down}`}
            stroke={clock >= limit.at ? toneColor("block") : INK}
            strokeWidth={1.4}
            strokeDasharray="5 3"
          />
          <Label
            x={xClock(limit.at)}
            y={L.limit.labelY}
            size={L.limit.size}
            weight={600}
            tone={clock >= limit.at ? "block" : "on"}
            mono
          >
            {limitName}
          </Label>
        </g>
      ) : null}
      {spans.map((span) => {
        const y = L.laneY[span.session];
        const from = xClock(span.from) + L.badgeR + 2;
        const to = Math.max(from, xClock(span.to));
        return (
          <g key={span.index} data-wait={span.waitedMs}>
            <Lane
              points={[
                [from, y],
                [to, y],
              ]}
              tone="block"
              weight={5}
              dashed={span.open}
              arrow={false}
            />
            <Label
              x={L.waitX(
                xClock(span.from),
                xClock(span.end),
                `${span.waitedMs} ms`.length * L.waitSize * 0.6,
              )}
              y={L.waitY}
              size={L.waitSize}
              weight={700}
              anchor="start"
              tone="block"
              mono
            >
              {`${span.waitedMs} ms`}
            </Label>
          </g>
        );
      })}

      {/* Statements reaching the table */}
      <Hops
        run={run}
        play={play}
        elapsed={elapsed}
        clock={clock}
        layout={L}
        store={store}
        xAt={xAt}
        rowY={rowY}
      />

      {/* Steps in time order */}
      {run.steps.map((step, index) => {
        const session = step.session as Session;
        const view = sent[index] ?? { kind: "pending" as const };
        const note = stepNote(step, view);
        const x = xAt(play.issueAt[index] ?? 0);
        const y = L.laneY[session];
        const badgeTone = stepTone(view);
        return (
          <g key={index}>
            {index === shownIndex ? (
              <circle cx={x} cy={y} r={L.badgeR + 4} fill="none" stroke={INK} strokeWidth={1.4} />
            ) : null}
            <StepBadge x={x} y={y} n={index + 1} r={L.badgeR} tone={badgeTone} />
            {L.verbs ? (
              <text
                x={x}
                y={session === "T1" ? y - L.badgeR - 16 : y + L.badgeR + 16}
                fontSize={L.verbSize}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={verbColor(badgeTone)}
                className="font-mono"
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

      {/* The statement just sent (or still waiting), and the last error */}
      {current && currentView
        ? lines.map((line, index) => (
            <text
              key={index}
              x={L.statement.at[0]}
              y={L.statement.at[1] + index * L.statement.line}
              fontSize={L.statement.size}
              dominantBaseline="middle"
              fill={currentView.kind === "pending" ? MUTED : toneInk(stepTone(currentView))}
              className="font-mono"
              xmlSpace="preserve"
            >
              {`${index === 0 ? prefix : indent}${line}`}
            </text>
          ))
        : null}
      {errors.map((line, index) => (
        <Label
          key={index}
          x={L.statement.at[0]}
          y={L.statement.at[1] + (lines.length + index) * L.statement.line}
          size={L.statement.size}
          anchor="start"
          tone="block"
          mono
        >
          {line}
        </Label>
      ))}

      <Table store={store} layout={L} copy={copy} rowY={rowY} />
    </g>
  );
}

/** Badge verbs in the badge's colour. */
function verbColor(tone: Tone): string {
  if (tone === "idle") return FAINT;
  return tone === "on" ? INK : toneInk(tone);
}

/**
 * A statement's trip to the table: a packet for `HOP_MS` after it is sent (or after its wait
 * ends), and a dashed amber line held at the row while it waits.
 */
function Hops({
  run,
  play,
  elapsed,
  clock,
  layout: L,
  store,
  xAt,
  rowY,
}: {
  readonly run: RecordedRun;
  readonly play: Playback;
  readonly elapsed: number;
  readonly clock: number;
  readonly layout: Layout;
  readonly store: StoreView;
  readonly xAt: (stageMs: number) => number;
  readonly rowY: (index: number) => number;
}) {
  const hops: ReactNode[] = [];
  run.steps.forEach((step, index) => {
    if (step.action === "begin" || step.action === "set") return;
    const view = viewAt(run, index, clock);
    if (view.kind === "pending" || view.kind === "skipped") return;
    const session = step.session as Session;
    const x = xAt(play.issueAt[index] ?? 0);
    if (view.kind === "waiting") {
      const row = store.rows.findIndex((item) => item.waiters.includes(session));
      const target = row >= 0 ? rowY(row) : L.store.y + L.store.h / 2;
      const points = L.hop(session, x, target);
      hops.push(
        <g key={index}>
          <Lane points={points} tone="block" weight={1.8} dashed />
          <Packet points={points} t={0.92} tone="block" r={L.badgeR * 0.45} />
        </g>,
      );
      return;
    }
    const startedAt =
      step.waitedMs > 0 ? play.stageAt(step.issuedMs + step.waitedMs) : (play.issueAt[index] ?? 0);
    const progress = (elapsed - startedAt) / HOP_MS;
    if (progress < 0 || progress >= 1) return;
    const ids = store.rows.map((row) => row.id);
    const named = /WHERE id = (\d+)/.exec(step.statement);
    const row = named ? ids.indexOf(Number(named[1])) : -1;
    const target = row >= 0 ? rowY(row) : L.store.y + L.store.h / 2;
    const points = L.hop(session, x, target);
    const failed = view.kind === "failed";
    hops.push(
      <g key={index}>
        <Lane points={points} tone={failed ? "block" : "on"} weight={1.8} />
        {failed ? null : (
          <Packet points={points} t={Math.min(1, progress * 1.4)} r={L.badgeR * 0.45} />
        )}
      </g>,
    );
  });
  return <g>{hops}</g>;
}

function Table({
  store,
  layout: L,
  copy,
  rowY,
}: {
  readonly store: StoreView;
  readonly layout: Layout;
  readonly copy: Copy;
  readonly rowY: (index: number) => number;
}) {
  const { x, y, w, h } = L.store;
  const headerY = y + L.header / 2 + 1;
  return (
    <g>
      <Node x={x + w / 2} y={y + h / 2} w={w} h={h} radius={10} role="store" />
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
        {store.table}
      </text>
      {store.rows.map((row, index) => (
        <TableRow
          key={row.id}
          row={row}
          box={{ x: x + 10, y: rowY(index) - L.rowH / 2, w: w - 20, h: L.rowH }}
          layout={L}
          copy={copy}
        />
      ))}
    </g>
  );
}

/** A small padlock in a 10 x 12 box whose top left is (x, y). */
function Padlock({
  x,
  y,
  color,
}: {
  readonly x: number;
  readonly y: number;
  readonly color: string;
}) {
  return (
    <g fill="none" stroke={color} strokeWidth={1.4}>
      <path d={`M${x + 2.5} ${y + 5.5}V${y + 3.5}a2.5 2.5 0 0 1 5 0V${y + 5.5}`} />
      <rect x={x + 0.7} y={y + 5.5} width={8.6} height={6.3} rx={1.2} fill={color} />
    </g>
  );
}

/** One row: id, owner, the committed value large, an uncommitted write, lock holders and waiters. */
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
  const mid = box.y + box.h / 2;
  // A job's status is short text, so its pending write starts closer.
  const pendingX = row.owner ? L.cols.pending : L.cols.owner + 64;
  const waited = row.waiters.length > 0;
  const held = row.holders.length > 0;
  const chipH = L.rowFont + 8;
  const charW = (L.rowFont - 1) * 0.6;
  // Chips from the right edge: waiters first (outermost), then holders.
  const chips: {
    key: string;
    text: string;
    tone: "block" | "on";
    dashed: boolean;
    lock: boolean;
  }[] = [
    ...row.holders.map((hold) => ({
      key: `h-${hold.session}`,
      text: hold.session,
      tone: "on" as const,
      dashed: hold.scanned,
      lock: true,
    })),
    ...row.waiters.map((session) => ({
      key: `w-${session}`,
      text: copy.waiter(session),
      tone: "block" as const,
      dashed: false,
      lock: false,
    })),
  ];
  const widths = chips.map(
    (chip) =>
      [...chip.text].reduce(
        (sum, char) => sum + (/[\uac00-\ud7af]/u.test(char) ? L.rowFont - 1 : charW),
        0,
      ) + (chip.lock ? 26 : 14),
  );
  // Right-aligned with a 5-unit gap: each chip starts after the widths of the chips to its right.
  const placed = chips.map((chip, index) => {
    const width = widths[index] ?? 0;
    const after = widths.slice(index + 1).reduce((sum, item) => sum + item + 5, 0);
    return { ...chip, x: box.x + box.w - 8 - after - width, width };
  });
  return (
    <g data-row={row.id} data-tone={waited ? "block" : held ? "held" : "idle"}>
      <rect
        x={box.x}
        y={box.y}
        width={box.w}
        height={box.h}
        rx={6}
        fill={waited ? STATE.block.soft : PAPER}
        stroke={waited ? STATE.block.strong : held ? INK : WIRE}
        strokeWidth={waited ? 1.8 : 1.2}
      />
      <text
        x={box.x + L.cols.id}
        y={mid}
        fontSize={L.rowFont - 1}
        dominantBaseline="middle"
        fill={MUTED}
        className="font-mono"
      >
        {row.id}
      </text>
      {row.owner ? (
        <text
          x={box.x + L.cols.owner}
          y={mid}
          fontSize={L.rowFont - 1}
          dominantBaseline="middle"
          fill={MUTED}
          className="font-mono"
        >
          {row.owner}
        </text>
      ) : null}
      <text
        x={box.x + (row.owner ? L.cols.value : L.cols.owner)}
        y={mid + 0.5}
        fontSize={row.owner ? L.rowFont + 6 : L.rowFont + 1}
        fontWeight={700}
        dominantBaseline="middle"
        fill={INK}
        className="font-mono tabular-nums"
      >
        {row.committed}
      </text>
      {row.pending ? (
        <g data-pending={row.pending.session}>
          <rect
            x={box.x + pendingX}
            y={mid - chipH / 2}
            width={`${row.pending.session} → ${row.pending.value}`.length * charW + 12}
            height={chipH}
            rx={4}
            fill={PAPER}
            stroke={INK}
            strokeWidth={1}
            strokeDasharray="4 3"
          />
          <text
            x={box.x + pendingX + 6}
            y={mid + 0.5}
            fontSize={L.rowFont - 1}
            dominantBaseline="middle"
            fill={INK}
            className="font-mono"
          >
            <title>{copy.pendingBy(row.pending.session)}</title>
            {`${row.pending.session} → ${row.pending.value}`}
          </text>
        </g>
      ) : null}
      {placed.map((chip) => {
        const color = chip.tone === "block" ? STATE.block.strong : INK;
        return (
          <g key={chip.key} data-chip={chip.key}>
            <rect
              x={chip.x}
              y={mid - chipH / 2}
              width={chip.width}
              height={chipH}
              rx={chipH / 3}
              fill={chip.tone === "block" ? STATE.block.soft : PAPER}
              stroke={color}
              strokeWidth={1.2}
              strokeDasharray={chip.dashed ? "3 2" : undefined}
            />
            {chip.lock ? <Padlock x={chip.x + 6} y={mid - 6.5} color={color} /> : null}
            <text
              x={chip.x + (chip.lock ? 20 : 7)}
              y={mid + 0.5}
              fontSize={L.rowFont - 1}
              fontWeight={600}
              dominantBaseline="middle"
              fill={chip.tone === "block" ? STATE.block.ink : INK}
              className="font-mono"
            >
              {chip.text}
            </text>
          </g>
        );
      })}
    </g>
  );
}
