import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

import { findPatternBySlug } from "@/entities/pattern/catalog";
import { COPY } from "@/entities/pattern/catalog/deadlock/copy";
import {
  RECORDED,
  runFor,
  settingsOf,
  type Database,
  type Params,
  type Scenario,
} from "@/entities/pattern/catalog/deadlock/simulation";
import {
  balancesAt,
  closingStep,
  commitRolledBack,
  CYCLE_SHARE,
  endKind,
  errorCode,
  errorLine,
  graphAt,
  isCutBy,
  liveOutcome,
  momentAt,
  ORDER_CHECK,
  outcomeTone,
  rowsChanged,
  statementParts,
  stepArgument,
  stepTone,
  stepVerb,
  viewsAt,
  waitSpans,
  type LiveOutcome,
  type LockOrder,
  type Moment,
} from "@/entities/pattern/catalog/deadlock/stage";
import { VERIFIED } from "@/entities/pattern/catalog/deadlock/verifiedRuns";
import type { RecordedRun } from "@/entities/pattern/catalog/gap-lock/replay";
import { patternPath } from "@/entities/pattern/model/pattern";
import { useLocale } from "@/shared/i18n/locale";
import {
  Diagram,
  Label,
  Lane,
  LoopMark,
  StepBadge,
  TxLane,
  ValueLabel,
} from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import {
  FAINT,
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
import { Deadline, TimeAxis, TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** One recorded step per second; the stage's +0.5 s button moves half a step. */
const STEP_MS = 1000;
const SESSIONS = ["T1", "T2"] as const;
const DATABASES: readonly Database[] = ["mysql", "postgresql"];
type Order = Exclude<Scenario, "detect-off">;
const ORDERS: readonly Order[] = ["opposite-order", "heavy-closer", "same-order"];
/** Entries the stage points to instead of re-explaining them; shown once they are published. */
const RELATED = ["retry", "pessimistic-locking", "gap-lock"] as const;
/** The detection strip runs to 2.5 s so both 1 s and 2 s limits and the 2020 ms timeout fit. */
const STRIP_MS = 2500;

type Copy = (typeof COPY)[keyof typeof COPY];

/** What the controls choose; a run is picked from it. */
interface Choice {
  readonly db: Database;
  /** innodb_deadlock_detect; PostgreSQL always checks. */
  readonly detect: boolean;
  readonly order: Order;
}

const DEFAULT_CHOICE: Choice = { db: "mysql", detect: true, order: "opposite-order" };

function paramsOf(choice: Choice): Params {
  if (choice.db === "mysql" && !choice.detect) return { db: "mysql", scenario: "detect-off" };
  return { db: choice.db, scenario: choice.order };
}

function isRecorded(choice: Choice): boolean {
  const params = paramsOf(choice);
  return (
    (choice.db === "mysql" || choice.detect) &&
    (choice.detect || choice.order === "opposite-order") &&
    RECORDED.some((item) => item.db === params.db && item.scenario === params.scenario)
  );
}

/** A change keeps the other choices when that run was recorded, else falls back to them. */
function withChange(choice: Choice, change: Partial<Choice>): Choice {
  let next = { ...choice, ...change };
  if (next.db === "postgresql") next = { ...next, detect: true };
  if (!next.detect) next = { ...next, order: "opposite-order" };
  return isRecorded(next) ? next : DEFAULT_CHOICE;
}

/* ---------- Geometry ---------- */

/** Positions for one diagram size. */
interface Geometry {
  readonly width: number;
  readonly lane: { x: number; w: number; chip: number; font: number };
  readonly laneGap: number;
  readonly stepLeft: number;
  readonly stepRoom: number;
  readonly badgeR: number;
  readonly text: { verb: number; arg: number; status: number; size: number };
  readonly statement: { size: number; line: number; room: number };
  /** The wait-for square: node size and the two columns. */
  readonly node: { w: number; h: number; font: number };
  readonly edgeFont: number;
  readonly value: { size: number; caption: number; observed: number };
  readonly order: { label: number; bar: number; size: number };
  readonly narrow: boolean;
}

const WIDE: Geometry = {
  width: 1000,
  lane: { x: 20, w: 600, chip: 44, font: 14 },
  laneGap: 96,
  stepLeft: 100,
  stepRoom: 500,
  badgeR: 13,
  text: { verb: -27, arg: 27, status: 43, size: 11 },
  statement: { size: 12.5, line: 17, room: 600 },
  node: { w: 84, h: 44, font: 13 },
  edgeFont: 11,
  value: { size: 30, caption: 13, observed: 11 },
  order: { label: 96, bar: 360, size: 11.5 },
  narrow: false,
};

const NARROW: Geometry = {
  width: 400,
  lane: { x: 8, w: 384, chip: 30, font: 11 },
  laneGap: 80,
  stepLeft: 52,
  stepRoom: 328,
  badgeR: 10,
  text: { verb: -22, arg: 22, status: 35, size: 9.5 },
  statement: { size: 10, line: 14, room: 384 },
  node: { w: 76, h: 46, font: 12 },
  edgeFont: 10,
  value: { size: 24, caption: 12, observed: 10 },
  order: { label: 78, bar: 230, size: 10 },
  narrow: true,
};

/** Width of a mono `text` at `size` (Hangul is full width). */
function monoWidth(text: string, size: number): number {
  let ems = 0;
  for (const char of text) ems += /[가-힯]/u.test(char) ? 1 : 0.6;
  return ems * size;
}

/** The statement as lines that fit `room`: the step and session, then the parts in order. */
function statementLines(G: Geometry, run: RecordedRun, cursor: number): string[] {
  const step = run.steps[cursor - 1];
  if (!step) return [];
  return packLines(`${cursor}  ${step.session}  `, statementParts(step), G);
}

function packLines(prefix: string, parts: readonly string[], G: Geometry): string[] {
  const lines: string[] = [];
  let line = prefix;
  // A statement too long for one line breaks before its WHERE.
  const pieces = parts.flatMap((part, index) => {
    const text = index < parts.length - 1 ? `${part};` : part;
    const where = text.indexOf(" WHERE ");
    return monoWidth(`${prefix}${text}`, G.statement.size) > G.statement.room && where > 0
      ? [text.slice(0, where), text.slice(where + 1)]
      : [text];
  });
  pieces.forEach((text) => {
    const candidate = line.trim() === "" || line === prefix ? `${line}${text}` : `${line} ${text}`;
    if (monoWidth(candidate, G.statement.size) <= G.statement.room || line === prefix)
      line = candidate;
    else {
      lines.push(line);
      line = `${" ".repeat(prefix.length)}${text}`;
    }
  });
  lines.push(line);
  return lines;
}

/** The latest client error, split at a comma when it does not fit. */
function errorLines(G: Geometry, run: RecordedRun, views: ReturnType<typeof viewsAt>): string[] {
  const failed = run.steps.filter((_, index) => views[index]?.kind === "failed").at(-1);
  if (!failed) return [];
  const text = errorLine(failed);
  if (monoWidth(text, G.statement.size - 1) <= G.statement.room) return [text];
  const cut = text.indexOf(", ");
  return cut > 0 ? [text.slice(0, cut + 1), `  ${text.slice(cut + 2)}`] : [text];
}

interface Layout {
  readonly G: Geometry;
  readonly height: number;
  readonly laneY: (slot: number) => number;
  readonly stepX: (n: number) => number;
  /** First statement line; the error lines follow the statement's reserved lines. */
  readonly statementY: number;
  readonly errorY: number;
  /** Node centres of the wait-for square. */
  readonly square: { left: number; right: number; top: number; bottom: number };
  /** The value's caption sits above `valueY`, the strip under it. */
  readonly valueAt: Point;
  readonly strip: { scale: TimeScale; y: number; titleY: number };
  readonly orderY: number;
}

function layoutFor(G: Geometry, run: RecordedRun): Layout {
  const steps = run.steps.length;
  const spacing = G.stepRoom / (steps - 1);
  // Reserve as many statement and error lines as the run ever needs, so nothing jumps.
  let statementMax = 1;
  let errorMax = 0;
  for (let cursor = 1; cursor <= steps; cursor += 1) {
    statementMax = Math.max(statementMax, statementLines(G, run, cursor).length);
    errorMax = Math.max(
      errorMax,
      errorLines(G, run, viewsAt(run, { cursor, cycle: false })).length,
    );
  }
  const textBlock = (statementMax + errorMax) * G.statement.line;
  const hasStrip = closingStep(run) !== null;
  const hasOrder = run.db === ORDER_CHECK.engine;
  const orderH = hasOrder ? 66 : 0;

  if (!G.narrow) {
    const laneTop = 70;
    const laneY = (slot: number) => laneTop + slot * G.laneGap;
    const statementY = laneY(1) + G.text.status + 26;
    const errorY = statementY + statementMax * G.statement.line;
    const orderY = statementY + textBlock + 22;
    const valueY = 262;
    const stripY = valueY + 92;
    const right = hasStrip ? stripY + 56 : valueY + 60;
    const left = orderY + (hasOrder ? orderH : 0);
    return {
      G,
      height: Math.ceil(Math.max(right, left) + 8),
      laneY,
      stepX: (n) => G.stepLeft + (n - 1) * spacing,
      statementY,
      errorY,
      square: { left: 724, right: 930, top: laneY(0), bottom: laneY(1) },
      valueAt: [660, valueY],
      strip: { scale: { x: 660, w: 300, maxMs: STRIP_MS }, y: stripY, titleY: stripY + 44 },
      orderY,
    };
  }

  const statementY = 16;
  const errorY = statementY + statementMax * G.statement.line;
  const laneTop = statementY + textBlock + 44;
  const laneY = (slot: number) => laneTop + slot * G.laneGap;
  const squareTop = laneY(1) + G.text.status + 64;
  const squareBottom = squareTop + 100;
  const valueY = squareBottom + 50 + G.node.h / 2 + G.value.caption + G.value.size * 0.62;
  const stripY = valueY + 84;
  const orderY = (hasStrip ? stripY + 64 : valueY + 54) + 10;
  return {
    G,
    height: Math.ceil(orderY + (hasOrder ? orderH : 0) + 4),
    laneY,
    stepX: (n) => G.stepLeft + (n - 1) * spacing,
    statementY,
    errorY,
    square: { left: 100, right: 300, top: squareTop, bottom: squareBottom },
    valueAt: [20, valueY],
    strip: { scale: { x: 20, w: 330, maxMs: STRIP_MS }, y: stripY, titleY: stripY + 44 },
    orderY,
  };
}

/* ---------- Outcome text ---------- */

function valueText(outcome: LiveOutcome, copy: Copy): string {
  switch (outcome.kind) {
    case "deadlock":
      return `${outcome.ms} ms`;
    case "timeout":
      return `${copy.values.timeout} ×${outcome.sessions.length}`;
    default:
      return copy.values[outcome.kind];
  }
}

function subText(outcome: LiveOutcome, copy: Copy): string {
  switch (outcome.kind) {
    case "waiting":
      return copy.sub.waiting(outcome.session);
    case "cycle":
      return copy.sub.cycle;
    case "deadlock":
      return copy.sub.deadlock(outcome.victim, outcome.code, outcome.sqlstate);
    case "timeout":
      return copy.sub.timeout(outcome.sessions.join(", "));
    case "queued":
      return copy.sub.queued(outcome.session);
    default:
      return "";
  }
}

/** The engine and exact version a run was recorded on, e.g. "MySQL 8.4.13". */
function engineName(db: Database): string {
  const version = (VERIFIED.versions[db]?.image ?? "").split(":")[1] ?? "";
  return `${db === "postgresql" ? "PostgreSQL" : "MySQL"} ${version}`;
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

function endTitle(copy: Copy, kind: LiveOutcome["kind"]): string {
  return kind === "deadlock" || kind === "timeout" || kind === "queued"
    ? copy.ends[kind]
    : copy.values[kind];
}

export function DeadlockDemo() {
  const copy = COPY[useLocale()];
  const [choice, setChoice] = useState<Choice>(DEFAULT_CHOICE);
  // Simulated time in ms; one recorded step per STEP_MS, held at the end.
  const [elapsed, setElapsed] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const params = paramsOf(choice);
  const run = runFor(VERIFIED, params);
  const stepCount = run.steps.length;
  const cursor = Math.min(stepCount, Math.floor(elapsed / STEP_MS));
  const progress = cursor >= stepCount ? 1 : (elapsed % STEP_MS) / STEP_MS;
  const moment = momentAt(run, cursor, progress);
  const outcome = liveOutcome(run, moment);
  const tone = outcomeTone(outcome.kind);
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
  const restart = (change: Partial<Choice>) => {
    setChoice((current) => withChange(current, change));
    setElapsed(0);
  };

  /** How the run would end with one control changed, for the option dots. */
  const endFor = (change: Partial<Choice>) => {
    const kind = endKind(runFor(VERIFIED, paramsOf(withChange(choice, change))));
    return { tone: outcomeTone(kind), title: endTitle(copy, kind) };
  };

  const L = layoutFor(narrow ? NARROW : WIDE, run);
  const pg = VERIFIED.versions.postgresql?.image ?? "";
  const mysql = VERIFIED.versions.mysql?.image ?? "";
  const orders = ORDERS.filter((order) => isRecorded({ ...choice, order }));
  const settings = settingsOf(params);

  return (
    <section aria-label={copy.title} className="grid w-full gap-5 text-slate-900">
      <div
        ref={diagramRef}
        className="mx-auto w-full max-w-[1100px]"
        data-outcome={outcome.kind}
        data-cursor={cursor}
        data-cycle={moment.cycle || undefined}
        data-clock={elapsed}
      >
        <Diagram width={L.G.width} height={L.height} title={copy.title}>
          <Timeline run={run} moment={moment} progress={progress} layout={L} copy={copy} />
          <WaitFor run={run} moment={moment} layout={L} copy={copy} />
          <Outcome
            run={run}
            outcome={outcome}
            moment={moment}
            progress={progress}
            layout={L}
            copy={copy}
          />
          {run.db === ORDER_CHECK.engine ? (
            <OrderCheck
              layout={L}
              copy={copy}
              current={
                params.scenario === "same-order"
                  ? "id-order"
                  : params.scenario === "heavy-closer"
                    ? null
                    : "call-order"
              }
            />
          ) : null}
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0,1fr) minmax(0,1fr) minmax(0,1.5fr)">
            <ControlColumn title={copy.databaseTitle} restarts>
              <ChoiceControl<Database>
                label={copy.database}
                param={choice.db === "postgresql" ? pg : mysql}
                value={choice.db}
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
            <ControlColumn title={copy.detectionTitle} restarts>
              {choice.db === "mysql" ? (
                <ChoiceControl<"ON" | "OFF">
                  label={copy.detection}
                  param="innodb_deadlock_detect"
                  tip={copy.detectionTip}
                  value={choice.detect ? "ON" : "OFF"}
                  options={(["ON", "OFF"] as const).map((value) => {
                    const end = endFor({ detect: value === "ON" });
                    return {
                      value,
                      label: (
                        <OptionLabel tone={end.tone} title={end.title} mono>
                          {value === "ON" ? copy.detectionOn : copy.detectionOff}
                        </OptionLabel>
                      ),
                    };
                  })}
                  onChange={(value) => restart({ detect: value === "ON" })}
                />
              ) : (
                <ChoiceControl<string>
                  label={copy.timeout}
                  param="deadlock_timeout"
                  tip={copy.timeoutTip}
                  value={settings.deadlock_timeout ?? "1s"}
                  options={[
                    {
                      value: settings.deadlock_timeout ?? "1s",
                      label: (
                        <OptionLabel tone={endFor({}).tone} title={endFor({}).title} mono>
                          {settings.deadlock_timeout ?? "1s"}
                        </OptionLabel>
                      ),
                    },
                  ]}
                  onChange={() => restart({})}
                />
              )}
            </ControlColumn>
            <ControlColumn
              title={copy.orderTitle}
              restarts
              tip={choice.detect ? undefined : copy.scenarioUnrecorded}
            >
              <ChoiceControl<Order>
                label={copy.scenario}
                tip={copy.scenarioTip[choice.order]}
                value={choice.order}
                options={orders.map((order) => {
                  const end = endFor({ order });
                  return {
                    value: order,
                    label: (
                      <OptionLabel tone={end.tone} title={end.title}>
                        {copy.scenarios[order]}
                      </OptionLabel>
                    ),
                  };
                })}
                onChange={(order) => restart({ order })}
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

/* ---------- Drawing ---------- */

/** Lanes, waits, numbered steps and the statement for one recorded run at a moment. */
function Timeline({
  run,
  moment,
  progress,
  layout: L,
  copy,
}: {
  readonly run: RecordedRun;
  readonly moment: Moment;
  readonly progress: number;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const { G } = L;
  const views = viewsAt(run, moment);
  const slotOf = (session: string) => Math.max(0, SESSIONS.indexOf(session as "T1"));
  const spans = waitSpans(run, moment, progress);
  const sessionTone = (session: string): Tone | undefined => {
    const mine = run.steps
      .map((step, index) => ({ step, view: views[index] }))
      .filter(({ step }) => step.session === session);
    if (mine.some(({ view }) => view?.kind === "waiting")) return "block";
    const last = mine.filter(({ view }) => view && view.kind !== "pending").at(-1);
    if (last?.view?.kind === "failed") return "fail";
    return undefined;
  };
  const lines = statementLines(G, run, moment.cursor);
  const current = run.steps[moment.cursor - 1];
  const currentView = views[moment.cursor - 1];
  const errors = errorLines(G, run, views);

  return (
    <g data-part="timeline">
      {SESSIONS.map((session, slot) => (
        <TxLane
          key={session}
          x={G.lane.x}
          y={L.laneY(slot)}
          w={G.lane.w}
          label={session}
          chipWidth={G.lane.chip}
          fontSize={G.lane.font}
          tone={sessionTone(session)}
        />
      ))}
      {spans.map((span) => (
        <Lane
          key={`${span.session}-${span.from}`}
          points={[
            [L.stepX(span.from), L.laneY(slotOf(span.session))],
            [L.stepX(span.to), L.laneY(slotOf(span.session))],
          ]}
          tone="block"
          weight={5}
          dashed={span.open}
          arrow={false}
        />
      ))}

      {run.steps.map((step, index) => {
        const view = views[index] ?? { kind: "pending" as const };
        const x = L.stepX(index + 1);
        const y = L.laneY(slotOf(step.session));
        const badgeTone = stepTone(view);
        const textFill =
          badgeTone === "idle" ? FAINT : badgeTone === "on" ? INK : toneInk(badgeTone);
        const arg = stepArgument(step);
        const rolledBack = view.kind === "done" && commitRolledBack(step);
        const statusText =
          view.kind === "waiting"
            ? copy.wait
            : view.kind === "failed"
              ? errorCode(step)
              : rolledBack
                ? copy.rollback
                : null;
        const statusTone: Tone = view.kind === "waiting" ? "block" : "fail";
        return (
          <g key={index} data-step-at={index + 1}>
            {index + 1 === moment.cursor ? (
              <circle
                data-ring=""
                cx={x}
                cy={y}
                r={G.badgeR + 4}
                fill="none"
                stroke={INK}
                strokeWidth={1.4}
              />
            ) : null}
            <StepBadge x={x} y={y} n={index + 1} r={G.badgeR} tone={badgeTone} />
            <StepText x={x} y={y + G.text.verb} size={G.text.size} fill={textFill}>
              {stepVerb(step)}
            </StepText>
            {arg ? (
              <StepText x={x} y={y + G.text.arg} size={G.text.size} fill={textFill} weight={600}>
                {arg}
              </StepText>
            ) : null}
            {statusText ? (
              <StepText
                x={x}
                y={y + (arg ? G.text.status : G.text.arg)}
                size={G.text.size}
                fill={toneInk(statusTone)}
                weight={600}
              >
                {statusText}
              </StepText>
            ) : null}
          </g>
        );
      })}

      {current && currentView
        ? lines.map((line, index) => (
            <Label
              key={index}
              x={G.lane.x}
              y={L.statementY + index * G.statement.line}
              size={G.statement.size}
              anchor="start"
              tone={stepTone(currentView)}
              mono
            >
              <tspan xmlSpace="preserve">{line}</tspan>
            </Label>
          ))
        : null}
      {errors.map((line, index) => (
        <Label
          key={`error-${index}`}
          x={G.lane.x}
          y={L.errorY + index * G.statement.line}
          size={G.statement.size - 1}
          anchor="start"
          tone="fail"
          mono
        >
          <tspan xmlSpace="preserve">{line}</tspan>
        </Label>
      ))}
    </g>
  );
}

/** The four corners of the square: T1 top left, row 2 top right, T2 bottom right, row 1 bottom left. */
function corners(L: Layout) {
  const { left, right, top, bottom } = L.square;
  return {
    T1: [left, top] as Point,
    T2: [right, bottom] as Point,
    1: [left, bottom] as Point,
    2: [right, top] as Point,
  };
}

/**
 * The wait-for picture: each transaction next to the two rows, an arrow from a row to the
 * transaction holding it and a dashed arrow from a transaction to the row it waits for. The
 * square closes into a cycle when each waits for the row the other holds.
 */
function WaitFor({
  run,
  moment,
  layout: L,
  copy,
}: {
  readonly run: RecordedRun;
  readonly moment: Moment;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const { G } = L;
  const at = corners(L);
  const graph = graphAt(run, moment);
  const views = viewsAt(run, moment);
  const balances = balancesAt(run, moment.cycle ? moment.cursor - 1 : moment.cursor);
  const closing = closingStep(run);
  // Rows changed when the cycle closed: what InnoDB weighs; shown from then on.
  const weights =
    closing !== null && moment.cursor >= closing
      ? rowsChanged(run, { cursor: closing, cycle: true })
      : rowsChanged(run, moment);
  const sessionTone = (session: string): Tone | undefined => {
    if (graph.waits[session] !== undefined) return "block";
    const last = run.steps
      .map((step, index) => ({ step, view: views[index] }))
      .filter(({ step, view }) => step.session === session && view && view.kind !== "pending")
      .at(-1);
    return last?.view?.kind === "failed" ? "fail" : undefined;
  };

  // Each side of the square joins one transaction and one row.
  const sides = [
    { session: "T1", row: 2, label: "above" },
    { session: "T2", row: 2, label: "right" },
    { session: "T2", row: 1, label: "below" },
    { session: "T1", row: 1, label: "left" },
  ] as const;
  const half = { w: G.node.w / 2 + 4, h: G.node.h / 2 + 4 };
  const ends = (from: Point, to: Point): [Point, Point] => {
    const horizontal = from[1] === to[1];
    const dir = horizontal ? Math.sign(to[0] - from[0]) : Math.sign(to[1] - from[1]);
    return horizontal
      ? [
          [from[0] + dir * half.w, from[1]],
          [to[0] - dir * half.w, to[1]],
        ]
      : [
          [from[0], from[1] + dir * half.h],
          [to[0], to[1] - dir * half.h],
        ];
  };
  const cycleTone: Tone = "block";

  return (
    <g data-part="wait-for">
      {sides.map(({ session, row, label }) => {
        const tx = at[session];
        const box = at[row];
        const holds = graph.holds[session]?.includes(row) ?? false;
        const waits = graph.waits[session] === row;
        const cut = !holds && !waits ? isCutBy(run, moment, session, row) : null;
        if (!holds && !waits && !cut) return null;
        const [from, to] = holds ? ends(box, tx) : ends(tx, box);
        const mid: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
        const text = cut ? cut : holds ? copy.holds : copy.waits;
        const textTone: Tone = cut ? "fail" : waits ? "block" : "idle";
        const offset = G.edgeFont * 0.6 + 9;
        const labelAt: Point =
          label === "above"
            ? [mid[0], mid[1] - offset]
            : label === "below"
              ? [mid[0], mid[1] + offset]
              : label === "left"
                ? [mid[0] - 8, mid[1]]
                : [mid[0] + 8, mid[1]];
        const anchor = label === "left" ? "end" : label === "right" ? "start" : "middle";
        const s = 5;
        return (
          <g
            key={`${session}-${row}`}
            data-edge={`${session}-${row}`}
            data-kind={cut ? "cut" : holds ? "holds" : "waits"}
          >
            <Lane
              points={[from, to]}
              tone={cut ? "fail" : waits ? cycleTone : "on"}
              weight={waits && graph.cycle ? 2.6 : 1.8}
              dashed={!holds}
              arrow={!cut}
            />
            {cut ? (
              <path
                d={`M${mid[0] - s} ${mid[1] - s}L${mid[0] + s} ${mid[1] + s}M${mid[0] + s} ${mid[1] - s}L${mid[0] - s} ${mid[1] + s}`}
                stroke={STATE.fail.strong}
                strokeWidth={2.2}
              />
            ) : null}
            <Label
              x={labelAt[0]}
              y={labelAt[1]}
              size={G.edgeFont}
              anchor={anchor}
              tone={textTone}
              weight={cut ? 650 : 500}
              mono
            >
              {text}
            </Label>
          </g>
        );
      })}

      {graph.cycle ? (
        <g data-cycle="">
          <LoopMark
            x={(L.square.left + L.square.right) / 2}
            y={(L.square.top + L.square.bottom) / 2 - 8}
            size={24}
            tone={cycleTone}
          />
          <Label
            x={(L.square.left + L.square.right) / 2}
            y={(L.square.top + L.square.bottom) / 2 + 16}
            size={G.edgeFont}
            tone={cycleTone}
            weight={650}
          >
            {copy.cycle}
          </Label>
        </g>
      ) : null}

      {SESSIONS.map((session) => {
        const [x, y] = at[session];
        const state = sessionTone(session);
        const colours = state ? STATE[state as "fail" | "block"] : null;
        const weight = weights[session] ?? 0;
        const weightY =
          session === "T1"
            ? y - G.node.h / 2 - G.edgeFont * 0.9 - 2
            : y + G.node.h / 2 + G.edgeFont * 0.9 + 2;
        return (
          <g key={session} data-node={session} data-tone={state}>
            <rect
              x={x - G.node.w / 2}
              y={y - G.node.h / 2}
              width={G.node.w}
              height={G.node.h}
              rx={10}
              fill={colours ? colours.soft : ROLE_FILL.client}
              stroke={colours ? colours.strong : INK}
              strokeWidth={colours ? 2 : 1.4}
            />
            <text
              x={x}
              y={y + 0.5}
              fontSize={G.node.font + 2}
              fontWeight={700}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={colours ? colours.ink : INK}
              className="font-mono"
            >
              {session}
            </text>
            {weight > 0 ? (
              <Label x={x} y={weightY} size={G.edgeFont} mono>
                {copy.rowsChanged(weight)}
              </Label>
            ) : null}
          </g>
        );
      })}

      {([1, 2] as const).map((id) => {
        const [x, y] = at[id];
        return (
          <g key={id} data-row={id}>
            <rect
              x={x - G.node.w / 2}
              y={y - G.node.h / 2}
              width={G.node.w}
              height={G.node.h}
              rx={6}
              fill={ROLE_FILL.store}
              stroke={INK}
              strokeWidth={1.4}
            />
            <text
              x={x}
              y={y - G.node.font * 0.62}
              fontSize={G.node.font - 1}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={MUTED}
              className="font-mono"
            >
              {copy.account(id)}
            </text>
            <text
              x={x}
              y={y + G.node.font * 0.8}
              fontSize={G.node.font + 1}
              fontWeight={700}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={INK}
              className="font-mono tabular-nums"
            >
              {balances[id]}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** The value beside the strip that measures it: how long the closing UPDATE took to come back. */
function Outcome({
  run,
  outcome,
  moment,
  progress,
  layout: L,
  copy,
}: {
  readonly run: RecordedRun;
  readonly outcome: LiveOutcome;
  readonly moment: Moment;
  readonly progress: number;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const { G } = L;
  const tone = outcomeTone(outcome.kind);
  const closing = closingStep(run);
  const closer = closing === null ? undefined : run.steps[closing - 1];
  const settings = settingsOf({
    db: run.db as Database,
    scenario: run.scenario as Scenario,
  });
  const [x, y] = L.valueAt;
  const sub = subText(outcome, copy);
  const decided =
    outcome.kind === "deadlock" || outcome.kind === "timeout" || outcome.kind === "queued";
  const scale = L.strip.scale;
  const stripY = L.strip.y;

  // The closing request's reply time: growing while the cycle stands, recorded once it is over.
  let bar: number | null = null;
  if (closer && closing !== null && moment.cursor >= closing) {
    bar = moment.cycle ? closer.elapsedMs * Math.min(1, progress / CYCLE_SHARE) : closer.elapsedMs;
  }
  const closerFailed = closer ? closer.result.startsWith("error") : false;
  const barTone: Tone = moment.cycle ? "block" : closerFailed ? "fail" : "on";
  const limit =
    run.db === "postgresql"
      ? { ms: 1000, label: `deadlock_timeout = ${settings.deadlock_timeout ?? ""}` }
      : settings.innodb_deadlock_detect === "OFF"
        ? {
            ms: Number(settings.innodb_lock_wait_timeout ?? 0) * 1000,
            label: `innodb_lock_wait_timeout = ${settings.innodb_lock_wait_timeout ?? ""}`,
          }
        : null;

  return (
    <g data-part="outcome">
      <ValueLabel
        x={x}
        y={y}
        size={G.value.size}
        captionSize={G.value.caption}
        caption={copy.outcome[outcome.kind]}
        value={valueText(outcome, copy)}
        sub={sub || undefined}
        tone={tone}
        subTone={tone === "idle" ? undefined : tone}
        anchor="start"
      />
      {decided ? (
        <Label
          x={x}
          y={y + G.value.size * 0.62 + G.value.caption * 2.3}
          size={G.value.observed}
          anchor="start"
          mono
        >
          {copy.observed(engineName(run.db as Database))}
        </Label>
      ) : null}

      {closing !== null ? (
        <g data-part="strip">
          {limit ? (
            <Deadline
              scale={scale}
              at={limit.ms}
              y1={stripY - 20}
              y2={stripY + 10}
              label={limit.label}
              size={G.edgeFont}
              tone={moment.cursor >= closing && !moment.cycle ? "fail" : "on"}
            />
          ) : null}
          <path
            d={`M${scale.x} ${stripY}H${scale.x + scale.w}`}
            stroke={WIRE}
            strokeWidth={1}
            strokeDasharray="2 3"
          />
          {bar !== null ? (
            <TimeRow
              scale={scale}
              y={stripY}
              h={10}
              spans={[{ from: 0, to: Math.max(bar, 12), tone: barTone }]}
              marks={!moment.cycle && closerFailed ? [{ at: bar, shape: "cut", tone: "fail" }] : []}
            />
          ) : null}
          <TimeAxis scale={scale} y={stripY + 14} ticks={[0, 1000, 2000]} size={G.edgeFont - 1} />
          <Label x={scale.x} y={L.strip.titleY} size={G.edgeFont} anchor="start">
            {copy.strip}
          </Label>
        </g>
      ) : null}
    </g>
  );
}

/** Retries in 200 concurrent transfers by lock order, on MySQL (the snippet check). */
function OrderCheck({
  layout: L,
  copy,
  current,
}: {
  readonly layout: Layout;
  readonly copy: Copy;
  readonly current: LockOrder | null;
}) {
  const { G } = L;
  const x = G.lane.x;
  const titleY = L.orderY;
  const rows: LockOrder[] = ["call-order", "id-order"];
  const barX = x + G.order.label;
  const scale = G.order.bar / ORDER_CHECK.transfers;
  return (
    <g data-part="order">
      <Label x={x} y={titleY} size={G.order.size} anchor="start" weight={600} tone="on">
        {copy.order.title(ORDER_CHECK.transfers)}
      </Label>
      <Label x={barX + G.order.bar} y={titleY} size={G.order.size - 1.5} anchor="end" mono>
        {copy.observed(engineName(ORDER_CHECK.engine))}
      </Label>
      {rows.map((order, index) => {
        const y = titleY + 22 + index * 20;
        const retries = ORDER_CHECK.retries[order];
        const active = order === current;
        return (
          <g key={order} data-order={order}>
            <Label
              x={x}
              y={y}
              size={G.order.size}
              anchor="start"
              tone={active ? "on" : "idle"}
              weight={active ? 650 : 400}
            >
              {copy.order[order]}
            </Label>
            <rect
              x={barX}
              y={y - 5}
              width={G.order.bar}
              height={10}
              rx={2}
              fill={PAPER}
              stroke={WIRE}
              strokeWidth={1}
            />
            {retries > 0 ? (
              <rect
                x={barX}
                y={y - 5}
                width={retries * scale}
                height={10}
                rx={2}
                fill={toneColor("fail")}
              />
            ) : null}
            <Label
              x={barX + G.order.bar + 8}
              y={y}
              size={G.order.size}
              anchor="start"
              tone={retries > 0 ? "fail" : "on"}
              weight={650}
              mono
            >
              {copy.order.retries(retries)}
            </Label>
          </g>
        );
      })}
    </g>
  );
}

function StepText({
  x,
  y,
  size,
  fill,
  weight = 400,
  children,
}: {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly fill: string;
  readonly weight?: number;
  readonly children: ReactNode;
}) {
  return (
    <text
      x={x}
      y={y}
      fontSize={size}
      fontWeight={weight}
      textAnchor="middle"
      dominantBaseline="middle"
      fill={fill}
      className="font-mono"
    >
      {children}
    </text>
  );
}
