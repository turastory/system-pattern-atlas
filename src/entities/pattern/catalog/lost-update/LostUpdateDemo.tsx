import { useRef, useState, type ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/lost-update/copy";
import {
  DATABASES,
  findRun,
  FIXES,
  ISOLATIONS,
  outcomeOf,
  STEP_COUNT,
  type Database,
  type Fix,
  type Isolation,
  type RecordedRun,
  type RunKey,
  type Session,
} from "@/entities/pattern/catalog/lost-update/simulation";
import {
  activeHops,
  counterAt,
  liveOutcome,
  outcomeTone,
  RUN_TONE,
  sessionBlocked,
  shortStatement,
  shownView,
  stepNote,
  stepTone,
  stepVerb,
  TABLE_SLOTS,
  waitSpans,
  type CounterView,
  type LiveOutcome,
  type StepNote,
} from "@/entities/pattern/catalog/lost-update/stage";
import { VERIFIED } from "@/entities/pattern/catalog/lost-update/verifiedRuns";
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

/** One recorded step per second; the stage's +0.5 s button moves half a step. */
const STEP_MS = 1000;
const END_MS = STEP_COUNT * STEP_MS;
const SESSIONS: readonly Session[] = ["T1", "T2"];
const DEFAULT_KEY: RunKey = { db: "postgresql", isolation: "READ COMMITTED", fix: "plain" };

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
  readonly noteY: Record<Session, number>;
  readonly noteSize: number;
  /** The statement just issued; a narrow stage breaks it before WHERE. */
  readonly statement: { at: Point; size: number; line: number; wrap: boolean };
  readonly store: Box;
  readonly header: number;
  readonly rowH: number;
  readonly rowGap: number;
  readonly rowFont: number;
  /** Row text columns relative to the store's left edge. */
  readonly cols: { name: number; value: number; versionName: number; version: number };
  readonly hop: (session: Session, index: number) => Point[];
  /** The outcome value; `room` is the widest it may get, centred on `at`. */
  readonly value: { at: Point; size: number; caption: number; room: number };
}

function storeHeight(header: number, rowH: number, rowGap: number): number {
  return header + TABLE_SLOTS * (rowH + rowGap) + 6;
}

/** Lanes at the left, the counter row at the right, the outcome under it. */
function wideLayout(): Layout {
  const header = 44;
  const rowH = 36;
  const rowGap = 8;
  const store = { x: 680, y: 56, w: 300, h: storeHeight(header, rowH, rowGap) };
  const laneY = { T1: 100, T2: 228 };
  const storeMid = store.y + store.h / 2;
  const valueY = store.y + store.h + 62;
  return {
    width: 1000,
    height: Math.max(valueY + 62, 340),
    lane: { x: 20, w: 600, chip: 44, font: 14 },
    laneY,
    stepX: (n) => 112 + (n - 1) * 68,
    badgeR: 14,
    verbs: true,
    noteY: { T1: laneY.T1 + 31, T2: laneY.T2 - 31 },
    noteSize: 12,
    statement: { at: [20, 290], size: 13, line: 20, wrap: false },
    store,
    header,
    rowH,
    rowGap,
    rowFont: 14,
    cols: { name: 14, value: 74, versionName: 104, version: 166 },
    hop: (session) => {
      const from: Point = [624, laneY[session]];
      const to: Point = [store.x - 6, storeMid + (session === "T1" ? -14 : 14)];
      return curve(from, [650, from[1]], [650, to[1]], to);
    },
    value: { at: [store.x + store.w / 2, valueY], size: 30, caption: 13, room: 300 },
  };
}

/**
 * The counter row on top, the lanes under it with their notes below each lane, then the
 * statement and the outcome. Reads and writes run straight up from a badge to the row, so they
 * cross no text: notes sit under their own badge and the other lane's badges alternate.
 */
function narrowLayout(): Layout {
  const header = 38;
  const rowH = 32;
  const rowGap = 6;
  const store = { x: 8, y: 6, w: 384, h: storeHeight(header, rowH, rowGap) };
  const top = store.y + store.h;
  const laneY = { T1: top + 44, T2: top + 112 };
  const stepX = (n: number) => 70 + (n - 1) * 44;
  const statementY = laneY.T2 + 58;
  const valueY = statementY + 3 * 16 + 52;
  return {
    width: 400,
    height: valueY + 58,
    lane: { x: 8, w: 384, chip: 34, font: 12 },
    laneY,
    stepX,
    badgeR: 12,
    verbs: false,
    noteY: { T1: laneY.T1 + 26, T2: laneY.T2 + 26 },
    noteSize: 10.5,
    statement: { at: [8, statementY], size: 10.5, line: 16, wrap: true },
    store,
    header,
    rowH,
    rowGap,
    rowFont: 13,
    cols: { name: 12, value: 66, versionName: 100, version: 160 },
    hop: (session, index) => {
      const x = stepX(index + 1);
      return [
        [x, laneY[session] - 14],
        [x, top + 4],
      ];
    },
    value: { at: [200, valueY], size: 24, caption: 12, room: 384 },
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
    case "none":
      return "block";
    case "skip":
      return "idle";
    default:
      return "on";
  }
}

function outcomeSub(outcome: LiveOutcome, counter: CounterView, copy: Copy): string {
  switch (outcome.kind) {
    case "serialization":
      return copy.outcomeSub.serialization(outcome.session, outcome.code, outcome.afterWait);
    case "deadlock":
      return copy.outcomeSub.deadlock(outcome.session, outcome.code);
    case "waiting":
    case "conflict":
      return copy.outcomeSub[outcome.kind](outcome.session);
    case "lost":
    case "both":
      return copy.outcomeSub[outcome.kind](counter.increments, counter.value);
    default:
      return "";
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

export function LostUpdateDemo() {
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
  const counter = counterAt(run, cursor);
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

  /** How the run would end with one part of the key changed, for the option dots. */
  const endOf = (change: Partial<RunKey>) => {
    const outcomeKind = outcomeOf(findRun(VERIFIED, { ...key, ...change }));
    return { tone: RUN_TONE[outcomeKind], title: copy.outcomes[endName(outcomeKind)] };
  };

  const L = narrow ? narrowLayout() : wideLayout();
  const pg = VERIFIED.versions.postgresql?.image ?? "";
  const mysql = VERIFIED.versions.mysql?.image ?? "";
  const engine = engineName(key.db);
  const valueSize = fitSize(copy.outcomes[outcome.kind], L.value.size, L.value.room);

  return (
    <section aria-label={copy.title} className="grid w-full gap-5 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1100px]" data-outcome={outcome.kind}>
        <Diagram width={L.width} height={L.height} title={copy.title}>
          <RunDiagram
            run={run}
            cursor={cursor}
            progress={progress}
            layout={L}
            copy={copy}
            counter={counter}
            lost={outcome.kind === "lost"}
          />
          <ValueLabel
            x={L.value.at[0]}
            y={L.value.at[1]}
            size={valueSize}
            captionSize={L.value.caption}
            caption={copy.outcome}
            value={copy.outcomes[outcome.kind]}
            sub={outcomeSub(outcome, counter, copy) || undefined}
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
          <ControlColumns template="minmax(0,1fr) minmax(0,1.6fr) minmax(0,1.6fr)">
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
              <ChoiceControl<Isolation>
                label={copy.isolation}
                param={
                  key.db === "postgresql"
                    ? "default_transaction_isolation"
                    : "transaction_isolation"
                }
                tip={copy.isolationTip}
                value={key.isolation}
                options={ISOLATIONS.map((isolation) => {
                  const end = endOf({ isolation });
                  return {
                    value: isolation,
                    label: (
                      <OptionLabel tone={end.tone} title={end.title} mono>
                        {isolation}
                      </OptionLabel>
                    ),
                  };
                })}
                onChange={(isolation) => restart({ isolation })}
              />
            </ControlColumn>
            <ControlColumn title={copy.writeTitle} restarts>
              <ChoiceControl<Fix>
                label={copy.fix}
                param={copy.fixSpec[key.fix]}
                tip={copy.fixTip[key.fix]}
                value={key.fix}
                options={FIXES.map((fix) => {
                  const end = endOf({ fix });
                  return {
                    value: fix,
                    label: (
                      <OptionLabel tone={end.tone} title={end.title}>
                        {copy.fixes[fix]}
                      </OptionLabel>
                    ),
                  };
                })}
                onChange={(fix) => restart({ fix })}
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

/** The largest font size up to `max` at which a mono `text` fits in `room` (Hangul is full width). */
function fitSize(text: string, max: number, room: number): number {
  let ems = 0;
  for (const char of text) ems += /[\uac00-\ud7af]/u.test(char) ? 1 : 0.6;
  return Math.min(max, Math.floor(room / ems));
}

/** The engine and exact version a run was recorded on, e.g. "PostgreSQL 17.12". */
function engineName(db: Database): string {
  const image = VERIFIED.versions[db]?.image ?? "";
  const version = image.split(":")[1] ?? "";
  return `${db === "postgresql" ? "PostgreSQL" : "MySQL"} ${version}`;
}

function endName(kind: ReturnType<typeof outcomeOf>): keyof Copy["outcomes"] {
  return kind === "aborted" ? "serialization" : kind;
}

/** The recorded statement, broken before WHERE on a narrow stage. */
function statementLines(text: string, wrap: boolean): string[] {
  const at = text.indexOf(" WHERE ");
  if (!wrap || at < 0) return [text];
  return [text.slice(0, at), text.slice(at + 1)];
}

/** Lanes, badges, hops and the counter row for one recorded run after `cursor` steps. */
function RunDiagram({
  run,
  cursor,
  progress,
  layout: L,
  copy,
  counter,
  lost,
}: {
  readonly run: RecordedRun;
  readonly cursor: number;
  readonly progress: number;
  readonly layout: Layout;
  readonly copy: Copy;
  readonly counter: CounterView;
  readonly lost: boolean;
}) {
  const hops = activeHops(run, cursor);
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
  const lines = current ? statementLines(shortStatement(current), L.statement.wrap) : [];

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

      {/* Reads and writes reaching the row */}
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
        const view = shownView(run, index, cursor);
        const note = stepNote(step, view);
        const x = L.stepX(index + 1);
        const y = L.laneY[session];
        const isCurrent = index + 1 === cursor;
        // The write whose value the counter kept twice turns red once the loss is final.
        const overwrote = lost && session === "T2" && step.action === "write";
        return (
          <g key={index}>
            {isCurrent ? (
              <circle cx={x} cy={y} r={L.badgeR + 4} fill="none" stroke={INK} strokeWidth={1.4} />
            ) : null}
            <StepBadge x={x} y={y} n={index + 1} r={L.badgeR} tone={stepTone(step, view)} />
            {L.verbs ? (
              <text
                x={x}
                y={session === "T1" ? y - L.badgeR - 16 : y + L.badgeR + 16}
                fontSize={L.badgeR + 0.5}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={verbColor(stepTone(step, view))}
              >
                {stepVerb(step)}
              </text>
            ) : null}
            {note ? (
              <Label
                x={x}
                y={L.noteY[session]}
                size={L.noteSize}
                weight={overwrote ? 700 : 500}
                tone={overwrote ? "fail" : noteTone(note)}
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
              fill={
                currentView.kind === "pending" ? MUTED : toneInk(stepTone(current, currentView))
              }
              className="font-mono"
              xmlSpace="preserve"
            >
              {index === 0 ? `${prefix}${line}` : line}
            </text>
          ))
        : null}
      {failure ? (
        <Label
          x={L.statement.at[0]}
          y={L.statement.at[1] + lines.length * L.statement.line}
          size={L.statement.size - (L.statement.wrap ? 1 : 0)}
          anchor="start"
          tone="block"
          mono
        >
          {errorLine(failure.errorCode, failure.sqlstate, failure.message)}
        </Label>
      ) : null}

      <CounterTable counter={counter} fix={run.fix as Fix} lost={lost} layout={L} copy={copy} />
    </g>
  );
}

/**
 * The verb over or under a badge, coloured like the badge. Drawn here rather than through the
 * badge's own label so it clears the ring around the current step.
 */
function verbColor(tone: Tone): string {
  if (tone === "idle") return FAINT;
  return tone === "on" ? INK : toneInk(tone);
}

/** The error as the client printed it, up to the hint after the semicolon. */
function errorLine(code: string, sqlstate: string, message: string): string {
  const text = message.split(";")[0] ?? message;
  return code ? `ERROR ${code} (${sqlstate}): ${text}` : `ERROR ${sqlstate}: ${text}`;
}

function CounterTable({
  counter,
  fix,
  lost,
  layout: L,
  copy,
}: {
  readonly counter: CounterView;
  readonly fix: Fix;
  readonly lost: boolean;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const { x, y, w, h } = L.store;
  const headerY = y + L.header / 2 + 2;
  const withVersion = fix === "version";
  const rowBox = (slot: number): Box => ({
    x: x + 10,
    y: y + L.header + slot * (L.rowH + L.rowGap),
    w: w - 20,
    h: L.rowH,
  });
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
        {copy.table}
        <tspan fontSize={L.rowFont - 2} fontWeight={400} fill={MUTED} dx={8}>
          {copy.tableSub}
        </tspan>
      </text>
      <CounterRow
        box={rowBox(0)}
        value={counter.value}
        version={withVersion ? counter.version : null}
        tone={lost ? "fail" : counter.locked ? "block" : "on"}
        layout={L}
      />
      {counter.pending.map((write, index) => (
        <CounterRow
          key={write.session}
          box={rowBox(index + 1)}
          value={write.value}
          version={withVersion ? write.value : null}
          pending={copy.uncommitted(write.session)}
          tone="on"
          layout={L}
        />
      ))}
    </g>
  );
}

/** One version of the row: committed (solid, the value large) or a pending write (dashed). */
function CounterRow({
  box,
  value,
  version,
  pending,
  tone,
  layout: L,
}: {
  readonly box: Box;
  readonly value: number;
  readonly version: number | null;
  readonly pending?: string;
  readonly tone: Tone;
  readonly layout: Layout;
}) {
  const state = tone === "fail" || tone === "block" ? STATE[tone] : null;
  const mid = box.y + box.h / 2;
  const ink = state ? state.ink : INK;
  const valueSize = pending ? L.rowFont : L.rowFont + 8;
  return (
    <g data-row={pending ? "pending" : "committed"} data-tone={tone}>
      <rect
        x={box.x}
        y={box.y}
        width={box.w}
        height={box.h}
        rx={6}
        fill={state ? state.soft : PAPER}
        stroke={state ? state.strong : pending ? INK : WIRE}
        strokeWidth={state ? 1.8 : 1.2}
        strokeDasharray={pending ? "5 4" : undefined}
      />
      <text
        x={box.x + L.cols.name}
        y={mid}
        fontSize={L.rowFont - 1}
        dominantBaseline="middle"
        fill={MUTED}
        className="font-mono"
      >
        value
      </text>
      <text
        x={box.x + L.cols.value}
        y={mid + 0.5}
        fontSize={valueSize}
        fontWeight={pending ? 500 : 700}
        dominantBaseline="middle"
        fill={ink}
        className="font-mono tabular-nums"
      >
        {value}
      </text>
      {version !== null ? (
        <>
          <text
            x={box.x + L.cols.versionName}
            y={mid}
            fontSize={L.rowFont - 1}
            dominantBaseline="middle"
            fill={MUTED}
            className="font-mono"
          >
            version
          </text>
          <text
            x={box.x + L.cols.version}
            y={mid}
            fontSize={L.rowFont}
            dominantBaseline="middle"
            fill={ink}
            className="font-mono tabular-nums"
          >
            {version}
          </text>
        </>
      ) : null}
      {pending ? (
        <text
          x={box.x + box.w - 10}
          y={mid}
          fontSize={L.rowFont - 3}
          textAnchor="end"
          dominantBaseline="middle"
          fill={MUTED}
          className="font-mono"
        >
          {pending}
        </text>
      ) : null}
    </g>
  );
}
