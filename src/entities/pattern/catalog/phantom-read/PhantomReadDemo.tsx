import { useRef, useState } from "react";

import { COPY } from "@/entities/pattern/catalog/phantom-read/copy";
import {
  findRun,
  ISOLATIONS,
  MODES,
  STEP_COUNT,
  stepView,
  tickAt,
  type Database,
  type Isolation,
  type Mode,
  type RecordedRun,
  type RunKey,
  type Session,
  type T1Result,
} from "@/entities/pattern/catalog/phantom-read/simulation";
import {
  activeHops,
  idList,
  isLockingRead,
  liveOutcome,
  outcomeTone,
  shortStatement,
  stepTone,
  stepVerb,
  storeAt,
  t1ResultAt,
  waitSpans,
  type LiveOutcome,
  type RowView,
} from "@/entities/pattern/catalog/phantom-read/stage";
import { VERIFIED } from "@/entities/pattern/catalog/phantom-read/verifiedRuns";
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
const DEFAULT_KEY: RunKey = { db: "mysql", isolation: "REPEATABLE READ", mode: "update" };
/** Table slots: orders 1, 2, the slot order 4 takes, order 3 (the next day). */
const SLOTS = 4;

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
  /** Step names beside the badges: T1 above, T2 below. Null leaves them out. */
  readonly verb: { offset: number; size: number; lockOffset: number; lockSize: number } | null;
  /** T1's ids and T2's wait, relative to the lane: T1 then T2. */
  readonly noteDy: Record<Session, number>;
  readonly noteSize: number;
  readonly statement: { at: Point; size: number };
  readonly store: Box;
  readonly header: number;
  readonly rowH: number;
  readonly rowGap: number;
  readonly rowFont: number;
  /** Row text columns, relative to the row's left edge. */
  readonly cols: { id: number; time: number; settled: number; tagEnd: number; seen: number };
  readonly hop: (session: Session, index: number) => Point[];
  readonly value: { at: Point; size: number; caption: number };
}

function storeHeight(header: number, rowH: number, rowGap: number): number {
  return header + SLOTS * (rowH + rowGap) + 8;
}

/** Lanes at the left, the table at the right, the outcome under the table. */
function wideLayout(): Layout {
  const header = 44;
  const rowH = 34;
  const rowGap = 8;
  const store = { x: 640, y: 56, w: 350, h: storeHeight(header, rowH, rowGap) };
  const laneY = { T1: 112, T2: 240 };
  const storeMid = store.y + store.h / 2;
  const valueY = store.y + store.h + 66;
  return {
    width: 1000,
    height: valueY + 64,
    lane: { x: 20, w: 580, chip: 44, font: 14 },
    laneY,
    stepX: (n) => 112 + (n - 1) * 66,
    badgeR: 14,
    verb: { offset: 34, size: 14, lockOffset: 54, lockSize: 11 },
    noteDy: { T1: 34, T2: -34 },
    noteSize: 12,
    statement: { at: [20, 314], size: 13 },
    store,
    header,
    rowH,
    rowGap,
    rowFont: 14,
    cols: { id: 14, time: 40, settled: 146, tagEnd: 298, seen: 313 },
    hop: (session) => {
      const from: Point = [604, laneY[session]];
      const to: Point = [store.x - 6, storeMid + (session === "T1" ? -14 : 14)];
      return curve(from, [622, from[1]], [622, to[1]], to);
    },
    value: { at: [store.x + store.w / 2, valueY], size: 30, caption: 13 },
  };
}

/** The statement line on top, lanes under it, the table full width, then the outcome. */
function narrowLayout(): Layout {
  const header = 38;
  const rowH = 32;
  const rowGap = 6;
  const laneY = { T1: 72, T2: 144 };
  const store = { x: 8, y: 192, w: 384, h: storeHeight(header, rowH, rowGap) };
  const stepX = (n: number) => 70 + (n - 1) * 44;
  const valueY = store.y + store.h + 56;
  return {
    width: 400,
    height: valueY + 56,
    lane: { x: 8, w: 384, chip: 34, font: 12 },
    laneY,
    stepX,
    badgeR: 12,
    verb: null,
    noteDy: { T1: -30, T2: -30 },
    noteSize: 10.5,
    statement: { at: [8, 16], size: 10.5 },
    store,
    header,
    rowH,
    rowGap,
    rowFont: 13,
    cols: { id: 12, time: 34, settled: 140, tagEnd: 326, seen: 346 },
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

const VERSION = {
  postgresql: `PostgreSQL ${VERIFIED.versions.postgresql?.image.split(":")[1] ?? ""}`,
  mysql: `MySQL ${VERIFIED.versions.mysql?.version ?? ""}`,
} as const;

function outcomeSub(outcome: LiveOutcome, copy: Copy): string {
  switch (outcome.kind) {
    case "phantom": {
      const first = outcome.first.ids ?? [];
      return outcome.result.action === "read"
        ? copy.outcomeSub.read(idList(first), idList(outcome.result.ids ?? []))
        : copy.outcomeSub.update(first.length, outcome.result.affected ?? 0);
    }
    case "blocked":
      return copy.outcomeSub.blocked(outcome.done);
    case "hidden":
      return copy.outcomeSub.hidden(idList(outcome.seen));
    default:
      return "";
  }
}

const STATUS_TONE = { fail: "fail", block: "block", on: "ok", idle: "ok", probe: "probe" } as const;

export function PhantomReadDemo() {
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

  const L = narrow ? narrowLayout() : wideLayout();
  const pg = VERIFIED.versions.postgresql?.image ?? "";
  const mysql = VERIFIED.versions.mysql?.image ?? "";
  const sub = outcomeSub(outcome, copy);

  return (
    <section aria-label={copy.title} className="grid w-full gap-5 text-slate-900">
      <div
        ref={diagramRef}
        className="mx-auto w-full max-w-[1100px]"
        data-outcome={outcome.kind}
        data-cursor={cursor}
      >
        <Diagram width={L.width} height={L.height} title={copy.title}>
          <RunDiagram run={run} cursor={cursor} progress={progress} layout={L} copy={copy} />
          <ValueLabel
            x={L.value.at[0]}
            y={L.value.at[1]}
            size={L.value.size}
            captionSize={L.value.caption}
            caption={copy.outcome}
            value={copy.outcomes[outcome.kind]}
            sub={sub || undefined}
            tone={tone}
            subTone={tone === "idle" ? undefined : tone}
          />
          {outcome.kind !== "running" ? (
            <Label
              x={L.value.at[0]}
              y={L.value.at[1] + L.value.size * 0.62 + L.value.caption * 2.3}
              size={L.value.caption - 1}
              mono
            >
              {copy.observed(VERSION[key.db])}
            </Label>
          ) : null}
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0,1fr) minmax(0,1.3fr) minmax(0,1.5fr)">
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
            </ControlColumn>
            <ControlColumn title={copy.statementsTitle} restarts>
              <ChoiceControl<Mode>
                label={copy.mode}
                tip={copy.modeTip}
                value={key.mode}
                options={MODES.map((mode) => ({
                  value: mode,
                  label: <span className="font-mono text-[11px]">{copy.modes[mode]}</span>,
                }))}
                onChange={(mode) => restart({ mode })}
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
  const tick = tickAt(run, cursor);
  const store = storeAt(run, cursor);
  const hops = activeHops(run, cursor);
  const spans = waitSpans(run, cursor, progress);
  const current = run.steps[cursor - 1];
  const currentView = current ? stepView(current, cursor - 1, cursor) : null;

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
          tone={tick.sessions[session] === "waiting" ? "block" : undefined}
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

      {/* Statements reaching the table */}
      {hops.map((hop) => {
        const points = L.hop(hop.session, hop.index);
        const path = hop.direction === "from-store" ? [...points].reverse() : points;
        return (
          <g key={hop.index} data-hop={hop.index + 1}>
            <Lane
              points={path}
              tone={hop.waiting ? "block" : "on"}
              weight={1.8}
              dashed={hop.waiting}
            />
            {hop.waiting ? (
              <Packet points={points} t={0.92} tone="block" r={L.badgeR * 0.45} />
            ) : progress >= 1 ? null : (
              <Packet points={path} t={Math.min(1, progress * 1.6)} r={L.badgeR * 0.45} />
            )}
          </g>
        );
      })}

      {/* Steps in time order */}
      {run.steps.map((step, index) => {
        const session = step.session as Session;
        const view = stepView(step, index, cursor);
        const x = L.stepX(index + 1);
        const y = L.laneY[session];
        const isCurrent = index + 1 === cursor;
        const badgeTone = stepTone(view);
        const verbTone: Tone = badgeTone === "idle" ? "idle" : badgeTone;
        const result = t1ResultAt(tick.t1, index);
        const side = session === "T1" ? -1 : 1;
        return (
          <g key={index} data-step-at={index + 1}>
            {isCurrent ? (
              <circle cx={x} cy={y} r={L.badgeR + 4} fill="none" stroke={INK} strokeWidth={1.4} />
            ) : null}
            <StepBadge x={x} y={y} n={index + 1} r={L.badgeR} tone={badgeTone} />
            {L.verb ? (
              <>
                <StepText
                  x={x}
                  y={y + side * L.verb.offset}
                  size={L.verb.size}
                  tone={verbTone}
                  text={stepVerb(step)}
                />
                {isLockingRead(step) ? (
                  <StepText
                    x={x}
                    y={y + side * L.verb.lockOffset}
                    size={L.verb.lockSize}
                    tone={verbTone}
                    text="FOR UPDATE"
                    mono
                  />
                ) : null}
              </>
            ) : null}
            {result ? (
              <ResultNote
                x={x}
                y={y + L.noteDy.T1}
                size={L.noteSize}
                result={result}
                first={tick.t1[0]?.ids ?? []}
                copy={copy}
              />
            ) : view.kind === "waiting" ? (
              <Label
                x={x}
                y={y + L.noteDy[session]}
                size={L.noteSize}
                weight={500}
                tone="block"
                mono
              >
                {copy.wait}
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

      <Table store={store} layout={L} copy={copy} />
    </g>
  );
}

/** A step name beside its badge, in the badge's tone (grey before it runs). */
function StepText({
  x,
  y,
  size,
  tone,
  text,
  mono = false,
}: {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly tone: Tone;
  readonly text: string;
  readonly mono?: boolean;
}) {
  return (
    <text
      x={x}
      y={y}
      fontSize={size}
      textAnchor="middle"
      dominantBaseline="middle"
      fill={tone === "idle" ? FAINT : tone === "on" ? INK : toneInk(tone)}
      className={mono ? "font-mono" : undefined}
    >
      {text}
    </text>
  );
}

/** What one of T1's range statements returned: the ids it read, or the rows it changed. */
function ResultNote({
  x,
  y,
  size,
  result,
  first,
  copy,
}: {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly result: T1Result;
  readonly first: readonly number[];
  readonly copy: Copy;
}) {
  const fail = toneInk("fail");
  return (
    <text
      x={x}
      y={y}
      fontSize={size}
      fontWeight={600}
      textAnchor="middle"
      dominantBaseline="middle"
      fill={INK}
      className="font-mono tabular-nums"
      data-result={result.phantom ? "phantom" : "same"}
    >
      {result.action === "update" ? (
        <tspan fill={result.phantom ? fail : INK}>{copy.rows(result.affected ?? 0)}</tspan>
      ) : (
        (result.ids ?? []).map((id, index) => (
          <tspan key={id} fill={first.includes(id) ? INK : fail}>
            {index > 0 ? "," : ""}
            {id}
          </tspan>
        ))
      )}
    </text>
  );
}

function Table({
  store,
  layout: L,
  copy,
}: {
  readonly store: ReturnType<typeof storeAt>;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const { x, y, w, h } = L.store;
  const headerY = y + L.header / 2 + 2;
  return (
    <g data-committed={idList(store.committed)}>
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
        {copy.table}
        <tspan fontSize={L.rowFont - 2} fontWeight={400} fill={MUTED} dx={8}>
          {copy.range}
        </tspan>
      </text>
      <Label
        x={x + 10 + L.cols.seen + 8}
        y={headerY}
        anchor="end"
        size={L.rowFont - 3}
        weight={600}
      >
        {copy.seenHead}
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
  const mid = box.y + box.h / 2;
  const state = row.tone === "fail" || row.tone === "block" ? STATE[row.tone] : null;
  // An empty slot shows nothing until T2 inserts order 4 (or a lock holds the gap).
  if (row.absent && !row.waiting && !row.gapLock) {
    return (
      <g data-row={row.id} data-state="empty">
        <rect
          x={box.x}
          y={box.y}
          width={box.w}
          height={box.h}
          rx={6}
          fill="none"
          stroke={WIRE}
          strokeWidth={1}
          strokeDasharray="2 4"
        />
      </g>
    );
  }
  const text = row.tone === "idle" ? FAINT : state ? state.ink : INK;
  const tag = row.waiting
    ? copy.waits("T2")
    : row.gapLock
      ? copy.gapLock
      : row.pending
        ? copy.uncommitted(row.pending)
        : null;
  const dashed = row.pending !== null || row.waiting || row.gapLock;
  return (
    <g
      data-row={row.id}
      data-tone={row.tone}
      data-seen={row.seen === null ? "none" : String(row.seen)}
      data-state={row.gapLock ? "gap" : row.waiting ? "waiting" : row.pending ? "pending" : "row"}
    >
      <rect
        x={box.x}
        y={box.y}
        width={box.w}
        height={box.h}
        rx={6}
        fill={state ? state.soft : PAPER}
        stroke={state ? state.strong : row.pending ? INK : WIRE}
        strokeWidth={state ? 1.8 : 1.2}
        strokeDasharray={dashed ? "5 4" : undefined}
      />
      {row.gapLock ? null : (
        <>
          <text
            x={box.x + L.cols.id}
            y={mid}
            fontSize={L.rowFont}
            fontWeight={700}
            dominantBaseline="middle"
            fill={text}
            className="font-mono"
          >
            {row.id}
          </text>
          <text
            x={box.x + L.cols.time}
            y={mid}
            fontSize={L.rowFont}
            dominantBaseline="middle"
            fill={text}
            className="font-mono"
          >
            {row.createdAt}
          </text>
        </>
      )}
      {row.settled ? (
        <text
          x={box.x + L.cols.settled}
          y={mid}
          fontSize={L.rowFont - 1}
          fontWeight={600}
          dominantBaseline="middle"
          fill={text}
          className="font-mono"
          data-settled
        >
          settled
        </text>
      ) : null}
      {tag ? (
        <text
          x={box.x + (row.gapLock ? L.cols.id : L.cols.tagEnd)}
          y={mid}
          fontSize={row.gapLock ? L.rowFont - 1 : L.rowFont - 3.5}
          fontWeight={row.gapLock ? 600 : 400}
          textAnchor={row.gapLock ? "start" : "end"}
          dominantBaseline="middle"
          fill={state ? state.ink : MUTED}
          className="font-mono"
        >
          {tag}
        </text>
      ) : null}
      {row.seen !== null ? (
        <circle
          cx={box.x + L.cols.seen}
          cy={mid}
          r={5}
          fill={row.seen ? (row.phantom ? toneColor("fail") : INK) : PAPER}
          stroke={row.phantom ? toneColor("fail") : row.seen ? INK : MUTED}
          strokeWidth={1.4}
        />
      ) : null}
    </g>
  );
}
