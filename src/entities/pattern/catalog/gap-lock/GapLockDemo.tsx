import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

import { findPatternBySlug } from "@/entities/pattern/catalog";
import { COPY } from "@/entities/pattern/catalog/gap-lock/copy";
import { sessionsOf, stepView, type RecordedRun } from "@/entities/pattern/catalog/gap-lock/replay";
import {
  RECORDED,
  runFor,
  type Database,
  type Params,
  type Scenario,
  type TransactionIsolation,
} from "@/entities/pattern/catalog/gap-lock/simulation";
import {
  axisPath,
  endKind,
  errorLine,
  indexRowsAt,
  liveOutcome,
  outcomeTone,
  shortStatement,
  stepArgument,
  stepTone,
  stepVerb,
  waitSpans,
  type IndexRow,
  type LiveOutcome,
} from "@/entities/pattern/catalog/gap-lock/stage";
import { VERIFIED } from "@/entities/pattern/catalog/gap-lock/verifiedRuns";
import { patternPath } from "@/entities/pattern/model/pattern";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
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
const DATABASES: readonly Database[] = ["mysql", "postgresql"];
const LEVELS: readonly TransactionIsolation[] = ["REPEATABLE-READ", "READ-COMMITTED"];
const SCENARIOS: readonly Scenario[] = [
  "missing-key",
  "check-then-insert",
  "insert-intention",
  "pk-equal",
  "index-equal",
  "no-index",
];
const DEFAULT_PARAMS: Params = {
  db: "mysql",
  transaction_isolation: "REPEATABLE-READ",
  scenario: "missing-key",
};
/** Index keys are placed on a linear scale over this range, so a gap is where its keys go. */
const DOMAIN = { idx_room: [5, 37], PRIMARY: [0, 7] } as const;

type Copy = (typeof COPY)[keyof typeof COPY];

/** Positions for one diagram size. */
interface Geometry {
  readonly width: number;
  readonly lane: { x: number; w: number; chip: number; font: number };
  readonly laneTop: number;
  readonly laneGap: number;
  readonly stepLeft: number;
  readonly stepRoom: number;
  readonly stepMax: number;
  readonly badgeR: number;
  /** Verb above a badge, argument and status under it, as offsets from the lane. */
  readonly text: { verb: number; arg: number; status: number; size: number };
  /** The statement line and the error line under it: above the lanes (narrow) or below. */
  readonly statementAbove: boolean;
  readonly statementSize: number;
  /** Index rows: axis span, supremum box, entry box, label lines. */
  readonly axis: { x0: number; x1: number; keyLeft: number; supW: number };
  readonly box: { w: number; h: number; font: number };
  readonly label: { size: number; line: number };
  /** Index name to the left of the axis (wide) or above it (narrow). */
  readonly nameLeft: boolean;
  readonly value: { size: number; caption: number; room: number; beside: boolean };
}

const WIDE: Geometry = {
  width: 1000,
  lane: { x: 20, w: 640, chip: 44, font: 14 },
  laneTop: 52,
  laneGap: 80,
  stepLeft: 104,
  stepRoom: 528,
  stepMax: 66,
  badgeR: 13,
  text: { verb: -27, arg: 27, status: 43, size: 11 },
  statementAbove: false,
  statementSize: 13,
  axis: { x0: 124, x1: 980, keyLeft: 150, supW: 74 },
  box: { w: 32, h: 28, font: 13 },
  label: { size: 11.5, line: 18 },
  nameLeft: true,
  value: { size: 30, caption: 13, room: 320, beside: true },
};

const NARROW: Geometry = {
  width: 400,
  lane: { x: 8, w: 384, chip: 30, font: 11 },
  laneTop: 76,
  laneGap: 76,
  stepLeft: 54,
  stepRoom: 326,
  stepMax: 42,
  badgeR: 10,
  text: { verb: -23, arg: 23, status: 38, size: 9.5 },
  statementAbove: true,
  statementSize: 10,
  axis: { x0: 8, x1: 392, keyLeft: 24, supW: 52 },
  box: { w: 24, h: 24, font: 11.5 },
  label: { size: 9.5, line: 15 },
  nameLeft: false,
  value: { size: 22, caption: 12, room: 384, beside: false },
};

/** Width of a mono `text` at `size` (Hangul is full width). */
function monoWidth(text: string, size: number): number {
  let ems = 0;
  for (const char of text) ems += /[가-힯]/u.test(char) ? 1 : 0.6;
  return ems * size;
}

/** The largest font size up to `max` at which a mono `text` fits in `room`. */
function fitSize(text: string, max: number, room: number): number {
  return Math.min(max, Math.floor(room / (monoWidth(text, 1) || 1)));
}

/* ---------- Index row geometry ---------- */

interface RowLabel {
  readonly text: string;
  readonly x: number;
  readonly w: number;
  readonly tone: Tone;
  readonly above: boolean;
}

interface PlacedLabel extends RowLabel {
  readonly level: number;
}

interface RowShape {
  readonly row: IndexRow;
  /** Entry centres in entry order. */
  readonly entryX: readonly number[];
  readonly supX: number;
  readonly labels: readonly PlacedLabel[];
  readonly ghosts: readonly { key: number; x: number }[];
  /** Gap spans with a lock (x from, x to), keyed by `gapBefore`. */
  readonly gaps: ReadonlyMap<number, readonly [number, number]>;
}

function keyX(G: Geometry, index: IndexRow["index"], key: number): number {
  const [from, to] = DOMAIN[index];
  const right = G.axis.x1 - G.axis.supW - G.box.w;
  return G.axis.keyLeft + ((key - from) / (to - from)) * (right - G.axis.keyLeft);
}

/** Stacks labels in levels so none overlaps another on its side of the axis. */
function stack(labels: readonly RowLabel[], pad: number): PlacedLabel[] {
  const placed: PlacedLabel[] = [];
  for (const label of [...labels].sort((a, b) => a.x - b.x)) {
    let level = 0;
    while (
      placed.some(
        (other) =>
          other.above === label.above &&
          other.level === level &&
          Math.abs(other.x - label.x) < (other.w + label.w) / 2 + pad,
      )
    )
      level += 1;
    placed.push({ ...label, level });
  }
  return placed;
}

function rowShape(G: Geometry, row: IndexRow, copy: Copy): RowShape {
  // Keys sit on a linear scale, pushed apart where two would touch (room 25 booked twice,
  // or 20 and 22 on a narrow stage), keeping index order.
  const step = G.box.w + 6;
  const last = G.axis.x1 - G.axis.supW - G.box.w / 2 - 6;
  const entryX = row.entries.map((entry) => keyX(G, row.index, entry.key));
  for (let i = 1; i < entryX.length; i += 1)
    entryX[i] = Math.max(entryX[i] ?? 0, (entryX[i - 1] ?? 0) + step);
  for (let i = entryX.length - 1; i >= 0; i -= 1)
    entryX[i] = Math.min(
      entryX[i] ?? 0,
      i === entryX.length - 1 ? last : (entryX[i + 1] ?? 0) - step,
    );
  const supX = G.axis.x1 - G.axis.supW / 2;
  const left = (position: number) =>
    position >= row.entries.length ? supX - G.axis.supW / 2 : (entryX[position] ?? 0) - G.box.w / 2;
  const right = (position: number) =>
    position < 0 ? G.axis.x0 : (entryX[position] ?? 0) + G.box.w / 2;
  const gaps = new Map<number, readonly [number, number]>();
  const labels: RowLabel[] = [];
  const ghosts: { key: number; x: number }[] = [];
  const clampX = (x: number, w: number) => Math.min(Math.max(x, w / 2 + 3), G.width - w / 2 - 3);
  const add = (text: string, x: number, tone: Tone, above: boolean) => {
    const w = monoWidth(text, G.label.size);
    labels.push({ text, x: clampX(x, w), w, tone, above });
  };

  for (const lock of row.locks) {
    const text = `${lock.session} ${lock.mode}`;
    if (lock.insertIntention) {
      let x: number | null = null;
      if (lock.waiting && lock.insertKey !== null) {
        // A waiting key goes between the entries around it.
        const key = lock.insertKey;
        const after = row.entries.findIndex((entry) => entry.key > key);
        const low = after > 0 ? (entryX[after - 1] ?? 0) + step : G.axis.x0;
        const high = after >= 0 ? (entryX[after] ?? 0) - step : last;
        x = Math.min(Math.max(keyX(G, row.index, key), low), high);
        if (!ghosts.some((ghost) => ghost.key === lock.insertKey))
          ghosts.push({ key: lock.insertKey, x });
      } else if (lock.insertEntry !== null) x = entryX[lock.insertEntry] ?? null;
      if (x !== null)
        add(
          lock.waiting ? `${text} ${copy.waiting}` : text,
          x,
          lock.waiting ? "block" : "idle",
          false,
        );
      continue;
    }
    let from: number | null = null;
    let to: number | null = null;
    if (lock.gapBefore !== null) {
      const span = [right(lock.gapBefore - 1) + 3, left(lock.gapBefore) - 3] as const;
      gaps.set(lock.gapBefore, span);
      [from, to] = span;
    }
    if (lock.record !== null) {
      const x = entryX[lock.record] ?? 0;
      from = from ?? x - G.box.w / 2;
      to = x + G.box.w / 2;
    }
    if (from !== null && to !== null) add(text, (from + to) / 2, "block", true);
  }
  return { row, entryX, supX, labels: stack(labels, 8), ghosts, gaps };
}

/** Most label levels above and below the axis over the whole run, so the layout holds still. */
function runLevels(G: Geometry, run: RecordedRun, copy: Copy): { above: number; below: number }[] {
  const levels = indexRowsAt(run, 0).map(() => ({ above: 0, below: 0 }));
  for (let cursor = 0; cursor <= run.steps.length; cursor += 1) {
    indexRowsAt(run, cursor).forEach((row, position) => {
      const shape = rowShape(G, row, copy);
      const slot = levels[position];
      if (!slot) return;
      for (const label of shape.labels) {
        if (label.above) slot.above = Math.max(slot.above, label.level + 1);
        else slot.below = Math.max(slot.below, label.level + 1);
      }
    });
  }
  return levels;
}

interface Layout {
  readonly G: Geometry;
  readonly height: number;
  readonly laneY: (slot: number) => number;
  readonly stepX: (n: number) => number;
  readonly statementY: number;
  readonly errorY: number;
  /** Axis y of each index row, and the label levels it leaves room for. */
  readonly rows: readonly { axisY: number; above: number; below: number }[];
  readonly valueAt: readonly [number, number];
}

function layoutFor(G: Geometry, run: RecordedRun, copy: Copy): Layout {
  const lanes = sessionsOf(run).length;
  const steps = run.steps.length;
  const spacing = Math.min(G.stepMax, G.stepRoom / (steps - 1));
  const laneY = (slot: number) => G.laneTop + slot * G.laneGap;
  const lastLane = laneY(lanes - 1);
  const statementY = G.statementAbove ? 14 : lastLane + 72;
  const errorY = statementY + G.statementSize + 7;
  let top = G.statementAbove ? lastLane + G.text.status + 22 : errorY + 18;
  const rows = runLevels(G, run, copy).map(({ above, below }) => {
    const name = G.nameLeft ? 0 : 20;
    const axisY = top + name + Math.max(above, 1) * G.label.line + G.box.h / 2 + 4;
    top = axisY + G.box.h / 2 + Math.max(below, 1) * G.label.line + 12;
    return { axisY, above, below };
  });
  const valueAt: [number, number] = G.value.beside
    ? [830, (laneY(0) + lastLane) / 2 + 12]
    : [G.width / 2, top + G.value.caption + G.value.size * 0.62 + 10];
  const bottom = G.value.beside ? top : valueAt[1] + G.value.size * 0.62 + G.value.caption * 3.4;
  return {
    G,
    height: Math.ceil(Math.max(bottom, statementY + 30) + 6),
    laneY,
    stepX: (n) => G.stepLeft + (n - 1) * spacing,
    statementY,
    errorY,
    rows,
    valueAt,
  };
}

/* ---------- Outcome text ---------- */

function outcomeSub(outcome: LiveOutcome, copy: Copy): string {
  switch (outcome.kind) {
    case "blocked":
      return copy.outcomeSub.blocked(outcome.rooms.join(", "), outcome.holder, outcome.done);
    case "deadlock":
      return copy.outcomeSub.deadlock(
        outcome.step.session,
        outcome.step.errorCode,
        outcome.step.sqlstate,
      );
    case "duplicate":
      return copy.outcomeSub.duplicate(outcome.room);
    case "free":
      return copy.outcomeSub.free(outcome.inserts);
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

function isRecorded(params: Params): boolean {
  return RECORDED.some(
    (item) =>
      item.db === params.db &&
      item.transaction_isolation === params.transaction_isolation &&
      item.scenario === params.scenario,
  );
}

/** A change of product or level keeps the scenario when it was recorded there, else missing-key. */
function withChange(params: Params, change: Partial<Params>): Params {
  const next = { ...params, ...change };
  return isRecorded(next) ? next : { ...next, scenario: "missing-key" };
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

export function GapLockDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState<Params>(DEFAULT_PARAMS);
  // Simulated time in ms; one recorded step per STEP_MS, held at the end.
  const [elapsed, setElapsed] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const run = runFor(VERIFIED, params);
  const stepCount = run.steps.length;
  const cursor = Math.min(stepCount, Math.floor(elapsed / STEP_MS));
  const progress = cursor >= stepCount ? 1 : (elapsed % STEP_MS) / STEP_MS;
  const outcome = liveOutcome(run, cursor);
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
  const restart = (change: Partial<Params>) => {
    setParams((current) => withChange(current, change));
    setElapsed(0);
  };

  /** How the run would end with one control changed, for the option dots. */
  const endFor = (change: Partial<Params>) => {
    const kind = endKind(runFor(VERIFIED, withChange(params, change)));
    return { tone: outcomeTone(kind), title: copy.outcomes[kind] };
  };

  const L = layoutFor(narrow ? NARROW : WIDE, run, copy);
  const pg = VERIFIED.versions.postgresql?.image ?? "";
  const mysql = VERIFIED.versions.mysql?.image ?? "";
  const valueText = copy.outcomes[outcome.kind];
  const valueSize = fitSize(valueText, L.G.value.size, L.G.value.room);
  const sub = outcomeSub(outcome, copy);
  const scenarios = SCENARIOS.filter((scenario) => isRecorded({ ...params, scenario }));
  const deadlockEntry = findPatternBySlug("deadlock");

  return (
    <section aria-label={copy.title} className="grid w-full gap-5 text-slate-900">
      <div
        ref={diagramRef}
        className="mx-auto w-full max-w-[1100px]"
        data-outcome={outcome.kind}
        data-cursor={cursor}
        data-clock={elapsed}
      >
        <Diagram width={L.G.width} height={L.height} title={copy.title}>
          <RunDiagram run={run} cursor={cursor} progress={progress} layout={L} copy={copy} />
          <ValueLabel
            x={L.valueAt[0]}
            y={L.valueAt[1]}
            size={valueSize}
            captionSize={L.G.value.caption}
            caption={copy.outcome}
            value={valueText}
            sub={sub || undefined}
            tone={tone}
            subTone={tone === "idle" ? undefined : tone}
          />
          {outcome.kind === "running" ? null : (
            <Label
              x={L.valueAt[0]}
              y={L.valueAt[1] + valueSize * 0.62 + L.G.value.caption * 2.4}
              size={L.G.value.caption - 2}
              mono
            >
              {copy.observed(engineName(params.db))}
            </Label>
          )}
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0,1fr) minmax(0,1.2fr) minmax(0,1.8fr)">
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
              <ChoiceControl<TransactionIsolation>
                label={copy.isolation}
                param={
                  params.db === "postgresql"
                    ? "default_transaction_isolation"
                    : "transaction_isolation"
                }
                tip={copy.isolationTip}
                value={params.transaction_isolation}
                options={LEVELS.map((level) => {
                  const end = endFor({ transaction_isolation: level });
                  return {
                    value: level,
                    label: (
                      <OptionLabel tone={end.tone} title={end.title} mono>
                        {level.replace("-", " ")}
                      </OptionLabel>
                    ),
                  };
                })}
                onChange={(transaction_isolation) => restart({ transaction_isolation })}
              />
            </ControlColumn>
            <ControlColumn title={copy.scenarioTitle} restarts tip={copy.scenarioUnrecorded}>
              <ChoiceControl<Scenario>
                label={copy.scenario}
                tip={copy.scenarioTip[params.scenario]}
                value={params.scenario}
                options={scenarios.map((scenario) => {
                  const end = endFor({ scenario });
                  return {
                    value: scenario,
                    label: (
                      <OptionLabel tone={end.tone} title={end.title} mono>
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
              {(["phantom-read", "deadlock"] as const).map((slug) => {
                const name = copy.links[slug];
                const published = slug === "phantom-read" || deadlockEntry !== undefined;
                return published ? (
                  <Link
                    key={slug}
                    to={patternPath({ slug, kind: "concept" })}
                    className="text-slate-800 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-800"
                  >
                    {name}
                  </Link>
                ) : (
                  <span key={slug} className="text-slate-500">
                    {name}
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

/* ---------- Drawing ---------- */

/** Lanes, badges and the index rows for one recorded run after `cursor` steps. */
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
  const { G } = L;
  const sessions = sessionsOf(run);
  const slotOf = (session: string) => Math.max(0, sessions.indexOf(session));
  const spans = waitSpans(run, cursor, progress);
  const current = run.steps[cursor - 1];
  const currentView = current ? stepView(current, cursor - 1, cursor) : null;
  const rows = indexRowsAt(run, cursor);
  // The client's error stays on screen once a statement failed.
  const failed = run.steps.find((step, index) => stepView(step, index, cursor).kind === "failed");
  const sessionTone = (session: string): Tone | undefined => {
    const views = run.steps
      .map((step, index) => ({ step, view: stepView(step, index, cursor) }))
      .filter(({ step }) => step.session === session);
    if (views.some(({ view }) => view.kind === "waiting")) return "block";
    if (views.some(({ view }) => view.kind === "failed")) return "fail";
    return undefined;
  };

  return (
    <g>
      {sessions.map((session, slot) => (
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
        const view = stepView(step, index, cursor);
        const x = L.stepX(index + 1);
        const y = L.laneY(slotOf(step.session));
        const badgeTone = stepTone(view);
        const textFill =
          badgeTone === "idle" ? FAINT : badgeTone === "on" ? INK : toneInk(badgeTone);
        const arg = stepArgument(step);
        const status =
          view.kind === "waiting" ? copy.wait : view.kind === "failed" ? step.errorCode : null;
        return (
          <g key={index} data-step-at={index + 1}>
            {index + 1 === cursor ? (
              <circle cx={x} cy={y} r={G.badgeR + 4} fill="none" stroke={INK} strokeWidth={1.4} />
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
            {status ? (
              <StepText
                x={x}
                y={y + G.text.status}
                size={G.text.size}
                fill={toneInk(badgeTone)}
                weight={600}
              >
                {status}
              </StepText>
            ) : null}
          </g>
        );
      })}

      {current && currentView ? (
        <Label
          x={G.lane.x}
          y={L.statementY}
          size={G.statementSize}
          anchor="start"
          tone={stepTone(currentView)}
          mono
        >
          {`${cursor}  ${current.session}  ${shortStatement(current)}`}
        </Label>
      ) : null}
      {failed ? (
        <Label x={G.lane.x} y={L.errorY} size={G.statementSize - 1} anchor="start" tone="fail" mono>
          {errorLine(failed)}
        </Label>
      ) : null}

      {rows.map((row, position) => {
        const at = L.rows[position];
        return at ? (
          <IndexRowView
            key={row.index}
            shape={rowShape(G, row, copy)}
            axisY={at.axisY}
            levelsAbove={at.above}
            G={G}
            copy={copy}
            column={copy.columns[row.index]}
          />
        ) : null;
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

/** One index as an ordered row of keys with the gaps between them and the locks on both. */
function IndexRowView({
  shape,
  axisY,
  levelsAbove,
  G,
  copy,
  column,
}: {
  readonly shape: RowShape;
  readonly axisY: number;
  readonly levelsAbove: number;
  readonly G: Geometry;
  readonly copy: Copy;
  readonly column: string;
}) {
  const { row, entryX, supX, labels, ghosts, gaps } = shape;
  const half = G.box.h / 2;
  const recordLocked = new Set(
    row.locks.flatMap((lock) => (lock.record !== null && !lock.waiting ? [lock.record] : [])),
  );
  const strongBlock = STATE.block;
  const labelY = (label: PlacedLabel) =>
    label.above
      ? axisY - half - G.label.line / 2 - 3 - label.level * G.label.line
      : axisY + half + G.label.line / 2 + 3 + label.level * G.label.line;
  const indexName = row.index;

  return (
    <g data-index={indexName}>
      {G.nameLeft ? (
        <>
          <text
            x={G.lane.x}
            y={axisY - 7}
            fontSize={13}
            fontWeight={700}
            dominantBaseline="middle"
            fill={INK}
            className="font-mono"
          >
            {indexName}
          </text>
          <text
            x={G.lane.x}
            y={axisY + 10}
            fontSize={11}
            dominantBaseline="middle"
            fill={MUTED}
            className="font-mono"
          >
            {column}
          </text>
        </>
      ) : (
        <text
          x={G.axis.x0}
          y={axisY - half - Math.max(1, levelsAbove) * G.label.line - 12}
          fontSize={11}
          fontWeight={700}
          dominantBaseline="middle"
          fill={INK}
          className="font-mono"
        >
          {indexName}
          <tspan fontWeight={400} fill={MUTED} dx={6}>
            {column}
          </tspan>
        </text>
      )}
      <path
        d={axisPath(
          G.axis.x0,
          supX - G.axis.supW / 2,
          axisY,
          [...entryX, ...ghosts.map((ghost) => ghost.x)],
          G.box.w,
        )}
        stroke={WIRE}
        strokeWidth={1.4}
      />

      {[...gaps.entries()].map(([before, [from, to]]) =>
        to > from ? (
          <rect
            key={`gap-${before}`}
            data-gap={before}
            x={from}
            y={axisY - half}
            width={to - from}
            height={G.box.h}
            rx={4}
            fill={strongBlock.soft}
            stroke={strongBlock.strong}
            strokeWidth={1.2}
          />
        ) : null,
      )}

      {row.entries.map((entry, position) => {
        const x = entryX[position] ?? 0;
        const locked = recordLocked.has(position);
        const state = entry.duplicate ? STATE.fail : locked ? strongBlock : null;
        return (
          <g
            key={`${entry.key}-${entry.id}`}
            data-entry={entry.key}
            data-state={entry.duplicate ? "duplicate" : entry.writer ? "uncommitted" : "committed"}
          >
            <rect
              x={x - G.box.w / 2}
              y={axisY - half}
              width={G.box.w}
              height={G.box.h}
              rx={4}
              fill={state ? state.soft : PAPER}
              stroke={state ? state.strong : INK}
              strokeWidth={state ? 2 : 1.3}
              strokeDasharray={entry.writer ? "4 3" : undefined}
            />
            <text
              x={x}
              y={axisY + 0.5}
              fontSize={G.box.font}
              fontWeight={700}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={state ? state.ink : INK}
              className="font-mono"
            >
              {entry.key}
            </text>
          </g>
        );
      })}

      {ghosts.map((ghost) => (
        <g key={`ghost-${ghost.key}`} data-ghost={ghost.key}>
          <rect
            x={ghost.x - G.box.w / 2}
            y={axisY - half}
            width={G.box.w}
            height={G.box.h}
            rx={4}
            fill={PAPER}
            stroke={strongBlock.strong}
            strokeWidth={1.6}
            strokeDasharray="4 3"
          />
          <text
            x={ghost.x}
            y={axisY + 0.5}
            fontSize={G.box.font}
            fontWeight={700}
            textAnchor="middle"
            dominantBaseline="middle"
            fill={strongBlock.ink}
            className="font-mono"
          >
            {ghost.key}
          </text>
        </g>
      ))}

      <rect
        x={supX - G.axis.supW / 2}
        y={axisY - half}
        width={G.axis.supW}
        height={G.box.h}
        rx={4}
        fill={PAPER}
        stroke={WIRE}
        strokeWidth={1.2}
        strokeDasharray="2 3"
      />
      <text
        x={supX}
        y={axisY + 0.5}
        fontSize={G.label.size - 1.5}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={MUTED}
        className="font-mono"
      >
        {copy.supremum}
      </text>

      {labels.map((label, index) => (
        <text
          key={index}
          x={label.x}
          y={labelY(label)}
          fontSize={G.label.size}
          fontWeight={600}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={label.tone === "idle" ? MUTED : toneInk(label.tone)}
          className="font-mono"
          data-lock={label.text}
        >
          {label.text}
        </text>
      ))}
    </g>
  );
}
