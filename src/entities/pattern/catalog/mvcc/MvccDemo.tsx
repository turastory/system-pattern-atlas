import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

import { COPY, rowName } from "@/entities/pattern/catalog/mvcc/copy";
import type { Database } from "@/entities/pattern/catalog/mvcc/simulation";
import {
  cleanupHeld,
  DATABASES,
  DEFAULT_STAGE,
  engineName,
  innodbTableBytes,
  LANES,
  LONG_CHOICES,
  NAPTIMES,
  observedBars,
  simParams,
  snapshotSpan,
  stageRun,
  stateAt,
  updateTransactions,
  type LaneName,
  type LongChoice,
  type ObservedBar,
  type SlotView,
  type StageEvent,
  type StageParams,
  type StageRun,
  type StageState,
  type UndoView,
} from "@/entities/pattern/catalog/mvcc/stage";
import { measured, VERIFIED } from "@/entities/pattern/catalog/mvcc/verifiedRuns";
import { patternPath } from "@/entities/pattern/model/pattern";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Glyph, Label, Node, StepBadge, TxLane, ValueLabel } from "@/shared/sim/diagram";
import {
  FAINT,
  GRID,
  INK,
  MUTED,
  PAPER,
  ROLE_FILL,
  STATE,
  WIRE,
  type Tone,
} from "@/shared/sim/palette";
import { ChoiceControl, ControlColumn, ControlColumns, InfoTip } from "@/shared/sim/panel";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** One event per second; the stage's +0.5 s button moves half an event. */
const EVENT_MS = 1000;

type Copy = (typeof COPY)[keyof typeof COPY];

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Positions for one diagram size and database. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly tickY: number;
  readonly laneY: Readonly<Record<LaneName, number>>;
  readonly lane: {
    readonly x: number;
    readonly w: number;
    readonly chip: number;
    readonly font: number;
  };
  /** x of a position on the time axis, in ticks. */
  readonly stepX: (at: number) => number;
  readonly badgeR: number;
  readonly note: { readonly y: number; readonly size: number };
  readonly heading: { readonly y: number; readonly size: number };
  readonly box: Box;
  readonly titleY: number;
  readonly titleSize: number;
  // PostgreSQL heap
  readonly page: {
    readonly x: (page: number) => number;
    /** Top of the page outline. */
    readonly y: (page: number) => number;
    readonly w: number;
    readonly slotW: number;
    readonly slotH: number;
    readonly pitch: number;
    readonly labelSize: number;
  };
  // InnoDB rows
  readonly undoLabelY: number;
  readonly rowY: (row: number) => number;
  readonly letterX: number;
  readonly record: { readonly x: number; readonly w: number };
  readonly undo: { readonly x: (index: number) => number; readonly w: number };
  readonly cellH: number;
  readonly cellText: { readonly value: number; readonly small: number };
  // Values next to the table
  readonly value: {
    readonly x: number;
    readonly y: number;
    readonly size: number;
    readonly caption: number;
  };
  readonly lines: {
    readonly x: number;
    readonly y: number;
    readonly dy: number;
    readonly size: number;
  };
  // Recorded runs
  readonly observed: {
    readonly y: number;
    readonly stacked: boolean;
    readonly rowH: number;
    readonly noteH: number;
    readonly labelX: number;
    readonly barX: number;
    readonly barW: number;
    readonly size: number;
    readonly noteSize: number;
  };
}

/** Lines in the observed strip, for its height. */
function observedLines(db: Database): { bars: number; notes: number } {
  const bars = observedBars(db);
  return {
    bars: bars.length,
    notes: bars.filter((bar) => bar.vacuum).length + (db === "mysql" ? 1 : 0),
  };
}

/** Lanes on top, the table at the left with its values at the right, the recorded runs under them. */
function wideLayout(db: Database): Layout {
  const box = { x: 20, y: 158, w: 640, h: 208 };
  const observedY = box.y + box.h + 30;
  const { bars, notes } = observedLines(db);
  const rowH = 18;
  return {
    width: 1000,
    height: observedY + 22 + (bars + notes - 1) * rowH + 18,
    tickY: 12,
    laneY: { L: 38, W: 70, cleanup: 102 },
    lane: { x: 20, w: 960, chip: 84, font: 12 },
    stepX: (at) => 150 + (at - 0.5) * 102,
    badgeR: 11,
    note: { y: 102 + 25, size: 11 },
    heading: { y: 144, size: 12 },
    box,
    titleY: box.y + 18,
    titleSize: 13,
    page: {
      x: (page) => 36 + page * 68,
      y: () => box.y + 46,
      w: 62,
      slotW: 54,
      slotH: 32,
      pitch: 36,
      labelSize: 10,
    },
    undoLabelY: box.y + 36,
    rowY: (row) => box.y + 48 + row * 40,
    letterX: 36,
    record: { x: 52, w: 62 },
    undo: { x: (index) => 200 + index * 56, w: 48 },
    cellH: 34,
    cellText: { value: 13, small: 9.5 },
    value: { x: 830, y: box.y + 58, size: 44, caption: 13 },
    lines: { x: 830, y: box.y + 122, dy: 20, size: 12 },
    observed: {
      y: observedY,
      stacked: false,
      rowH,
      noteH: rowH,
      labelX: 20,
      barX: 320,
      barW: 520,
      size: 12,
      noteSize: 11,
    },
  };
}

/** Narrow: the same order top to bottom, pages wrapped five to a row, values under the table. */
function narrowLayout(db: Database): Layout {
  const pg = db === "postgresql";
  const box = { x: 8, y: 150, w: 384, h: pg ? 346 : 216 };
  const valueY = box.y + box.h + 48;
  const linesY = valueY + 52;
  const observedY = linesY + 4 * 17 + 34;
  const { bars, notes } = observedLines(db);
  const rowH = 36;
  const noteH = 16;
  return {
    width: 400,
    height: observedY + 36 + bars * rowH + notes * noteH,
    tickY: 12,
    laneY: { L: 34, W: 66, cleanup: 98 },
    lane: { x: 8, w: 384, chip: 64, font: 9.5 },
    stepX: (at) => 86 + (at - 0.5) * 37,
    badgeR: 8.5,
    note: { y: 98 + 21, size: 9.5 },
    heading: { y: 138, size: 10.5 },
    box,
    titleY: box.y + 15,
    titleSize: 12,
    page: {
      x: (page) => 17 + (page % 5) * 74,
      y: (page) => box.y + 40 + Math.floor(page / 5) * 160,
      w: 68,
      slotW: 60,
      slotH: 30,
      pitch: 34,
      labelSize: 9.5,
    },
    undoLabelY: box.y + 32,
    rowY: (row) => box.y + 44 + row * 42,
    letterX: 18,
    record: { x: 28, w: 46 },
    undo: { x: (index) => 96 + index * 36, w: 32 },
    cellH: 34,
    cellText: { value: 12, small: 9 },
    value: { x: 200, y: valueY, size: 36, caption: 11 },
    lines: { x: 200, y: linesY, dy: 17, size: 10.5 },
    observed: {
      y: observedY,
      stacked: true,
      rowH,
      noteH,
      labelX: 8,
      barX: 8,
      barW: 300,
      size: 11,
      noteSize: 9.5,
    },
  };
}

const STATUS_TONE = { fail: "fail", block: "block", on: "ok", idle: "ok", probe: "probe" } as const;

/** Thousands separators, as the guide writes counts ("10,000"). */
const grouped = (value: number) => value.toLocaleString("en-US");

export function MvccDemo() {
  const copy = COPY[useLocale()];
  const [stage, setStage] = useState<StageParams>(DEFAULT_STAGE);
  // Simulated time in ms; one event per EVENT_MS, held at the end.
  const [elapsed, setElapsed] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const run = stageRun(simParams(stage));
  const total = run.events.length;
  const cursor = Math.min(total, Math.floor(elapsed / EVENT_MS));
  const state = stateAt(run, cursor);
  const held = heldCount(state);
  const status: StageStatus = {
    text: copy.status(state.tick, run.params.ticks),
    tone: STATUS_TONE[held > 0 ? "block" : "on"],
  };

  // Events are discrete: frame time accumulates until it crosses the next event.
  useStageClock(
    (ms) => setElapsed((value) => Math.min(total * EVENT_MS, value + ms)),
    elapsed,
    status,
  );

  /** Every control replays the model from tick 0. */
  const restart = (change: Partial<StageParams>) => {
    setStage((current) => ({ ...current, ...change }));
    setElapsed(0);
  };

  const L = narrow ? narrowLayout(stage.db) : wideLayout(stage.db);
  const pgImage = VERIFIED.versions.postgresql.image;
  const mysqlImage = VERIFIED.versions.mysql.image;
  const pg = stage.db === "postgresql";
  const oldMs = measured("mysql", "hot-row", "time-old-reader");
  const newMs = measured("mysql", "hot-row", "time-new-reader");

  return (
    <section aria-label={copy.title} className="grid w-full gap-5 text-slate-900">
      <div
        ref={diagramRef}
        className="mx-auto w-full max-w-[1100px]"
        data-cursor={cursor}
        data-pages={state.pages}
        data-hll={state.historyListLength}
      >
        <Diagram width={L.width} height={L.height} title={copy.title}>
          <Timeline run={run} cursor={cursor} layout={L} copy={copy} />
          <Label x={L.box.x} y={L.heading.y} size={L.heading.size} anchor="start">
            {copy.model(run.params.rows, run.params.tuplesPerPage)}
          </Label>
          {pg ? (
            <Heap state={state} perPage={run.params.tuplesPerPage} layout={L} copy={copy} />
          ) : (
            <UndoChains state={state} layout={L} copy={copy} />
          )}
          <Values run={run} state={state} layout={L} copy={copy} />
          <Observed db={stage.db} layout={L} copy={copy} />
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="border-t border-slate-300/70 pt-4">
          <ControlColumns
            template={
              pg ? "minmax(0,0.9fr) minmax(0,1fr) minmax(0,1.2fr)" : "minmax(0,1fr) minmax(0,1.8fr)"
            }
          >
            <ControlColumn title={copy.databaseTitle} restarts>
              <ChoiceControl<Database>
                label={copy.database}
                param={pg ? pgImage : mysqlImage}
                value={stage.db}
                options={DATABASES.map((db) => ({ value: db, label: copy.databases[db] }))}
                onChange={(db) => restart({ db })}
              />
            </ControlColumn>
            <ControlColumn title={copy.longTitle} restarts>
              <ChoiceControl<LongChoice>
                label={copy.long}
                param={pg ? "REPEATABLE READ" : "WITH CONSISTENT SNAPSHOT"}
                tip={copy.longTip}
                value={stage.long}
                options={LONG_CHOICES.map((long) => ({ value: long, label: copy.longs[long] }))}
                onChange={(long) => restart({ long })}
              />
            </ControlColumn>
            {pg ? (
              <ControlColumn title={copy.vacuumTitle} restarts>
                <ChoiceControl<number>
                  label={copy.naptime}
                  param="autovacuum_naptime"
                  tip={copy.naptimeTip}
                  value={stage.naptime}
                  options={NAPTIMES.map((naptime) => ({
                    value: naptime,
                    label: <span className="font-mono text-[11px]">{copy.naptimes(naptime)}</span>,
                  }))}
                  onChange={(naptime) => restart({ naptime })}
                />
              </ControlColumn>
            ) : null}
          </ControlColumns>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px]">
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
              {copy.recorded(VERIFIED.date, pgImage, mysqlImage)}
              <InfoTip
                text={pg ? copy.recordedTip.postgresql : copy.recordedTip.mysql(oldMs, newMs)}
              />
            </p>
            <p className="inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-500">
              <span>{copy.related}</span>
              {(["snapshot-isolation", "isolation-levels"] as const).map((slug) => (
                <Link
                  key={slug}
                  to={patternPath({ slug, kind: "concept" })}
                  className="text-slate-800 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-800"
                >
                  {copy.links[slug]}
                </Link>
              ))}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Dead versions an open snapshot keeps: heap tuples (PostgreSQL) or undo records (InnoDB). */
function heldCount(state: StageState): number {
  return (
    state.held +
    state.rows.reduce(
      (sum, row) => sum + row.chain.filter((version) => version.kind === "held").length,
      0,
    )
  );
}

function eventTone(event: StageEvent, cursor: number): Tone {
  if (event.n > cursor) return "idle";
  return event.kind === "vacuum" && cleanupHeld(event.state.cleanup) ? "block" : "on";
}

/** Tick axis, the three lanes, L's snapshot band and the numbered events. */
function Timeline({
  run,
  cursor,
  layout: L,
  copy,
}: {
  readonly run: StageRun;
  readonly cursor: number;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const pg = run.params.db === "postgresql";
  const span = snapshotSpan(run, cursor);
  const pad = L.badgeR + 3;
  const laneLabel: Record<LaneName, string> = {
    L: copy.lanes.L,
    W: copy.lanes.W,
    cleanup: pg ? copy.lanes.vacuum : copy.lanes.purge,
  };
  const ticks = Array.from({ length: run.params.ticks }, (_, index) => index + 1);
  return (
    <g>
      <Label x={L.lane.x} y={L.tickY} size={L.lane.font - 1} anchor="start">
        {copy.tick}
      </Label>
      {ticks.map((tick) => (
        <Label key={tick} x={L.stepX(tick)} y={L.tickY} size={L.lane.font - 1} mono>
          {tick}
        </Label>
      ))}
      {span ? (
        <rect
          data-band="L"
          x={L.stepX(span.from) - pad}
          y={L.laneY.L - pad}
          width={L.stepX(span.to) - L.stepX(span.from) + pad * 2}
          height={pad * 2}
          rx={pad}
          fill={ROLE_FILL.store}
          stroke={GRID}
          strokeWidth={1}
        />
      ) : null}
      {LANES.map((lane) => (
        <TxLane
          key={lane}
          x={L.lane.x}
          y={L.laneY[lane]}
          w={L.lane.w}
          label={laneLabel[lane]}
          role={lane === "cleanup" ? "worker" : "client"}
          chipWidth={L.lane.chip}
          fontSize={L.lane.font}
        />
      ))}
      {run.events.map((event) => {
        const x = L.stepX(event.at);
        const y = L.laneY[event.lane];
        const tone = eventTone(event, cursor);
        const cleanup = event.state.cleanup;
        const showNote =
          event.n <= cursor && (event.kind === "vacuum" || event.kind === "purge") && cleanup;
        return (
          <g key={event.n} data-event={event.kind}>
            {event.n === cursor ? (
              <circle cx={x} cy={y} r={L.badgeR + 4} fill="none" stroke={INK} strokeWidth={1.4} />
            ) : null}
            <StepBadge x={x} y={y} n={event.n} r={L.badgeR} tone={tone} />
            {showNote ? (
              <Label
                x={x}
                y={L.note.y}
                size={L.note.size}
                tone={tone === "block" ? "block" : "idle"}
                weight={tone === "block" ? 700 : 500}
                mono
              >
                {cleanup.removed > 0 ? `-${cleanup.removed}` : "0"}
              </Label>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

const CELL_TONE = {
  live: { fill: PAPER, stroke: INK, text: INK, small: MUTED, dash: undefined, width: 1.2 },
  held: {
    fill: STATE.block.soft,
    stroke: STATE.block.strong,
    text: STATE.block.ink,
    small: STATE.block.ink,
    dash: undefined,
    width: 1.6,
  },
  dead: { fill: PAPER, stroke: WIRE, text: FAINT, small: FAINT, dash: "4 3", width: 1.2 },
} as const;

/** The small "L" tag inside a version L's SELECT would return. */
function LongTag({ x, y }: { readonly x: number; readonly y: number }) {
  return (
    <g data-reader="L">
      <rect
        x={x}
        y={y}
        width={12}
        height={12}
        rx={5.5}
        fill={ROLE_FILL.store}
        stroke={GRID}
        strokeWidth={1}
      />
      <text
        x={x + 6}
        y={y + 6}
        fontSize={7.5}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={INK}
        className="font-mono"
      >
        L
      </text>
    </g>
  );
}

/** The table box with its title row and an optional legend at the right. */
function TableBox({
  layout: L,
  title,
  legend,
  tone,
}: {
  readonly layout: Layout;
  readonly title: string;
  readonly legend: string;
  readonly tone?: Tone;
}) {
  const { x, y, w, h } = L.box;
  return (
    <g>
      <Node x={x + w / 2} y={y + h / 2} w={w} h={h} radius={10} role="store" tone={tone} />
      <Glyph kind="database" x={x + 18} y={L.titleY} scale={0.58} />
      <text
        x={x + 32}
        y={L.titleY}
        fontSize={L.titleSize}
        fontWeight={700}
        dominantBaseline="middle"
        fill={INK}
        className="font-mono"
      >
        {title}
      </text>
      <Label x={x + w - 12} y={L.titleY} size={L.titleSize - 3} anchor="end" mono>
        {legend}
      </Label>
    </g>
  );
}

/** PostgreSQL: every heap page and its tuple slots, live, dead, kept for L, or free. */
function Heap({
  state,
  perPage,
  layout: L,
  copy,
}: {
  readonly state: StageState;
  readonly perPage: number;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const P = L.page;
  const pages = Array.from({ length: state.pages }, (_, page) => page);
  return (
    <g>
      <TableBox layout={L} title={copy.heap} legend={copy.xminXmax} />
      {pages.map((page) => {
        const x = P.x(page);
        const y = P.y(page);
        return (
          <g key={page} data-page={page}>
            <Label x={x + P.w / 2} y={y - 9} size={P.labelSize} mono>
              {`${copy.page} ${page}`}
            </Label>
            <rect
              x={x}
              y={y}
              width={P.w}
              height={P.pitch * perPage + 4}
              rx={5}
              fill="none"
              stroke={GRID}
              strokeWidth={1}
            />
            {Array.from({ length: perPage }, (_, index) => {
              const slot = state.slots[page * perPage + index];
              return (
                <Slot
                  key={index}
                  slot={slot}
                  x={x + (P.w - P.slotW) / 2}
                  y={y + 4 + index * P.pitch}
                  layout={L}
                />
              );
            })}
          </g>
        );
      })}
    </g>
  );
}

function Slot({
  slot,
  x,
  y,
  layout: L,
}: {
  readonly slot: SlotView | undefined;
  readonly x: number;
  readonly y: number;
  readonly layout: Layout;
}) {
  const w = L.page.slotW;
  const h = L.page.slotH;
  if (!slot?.version || slot.kind === "free")
    return (
      <rect
        data-slot="free"
        x={x}
        y={y}
        width={w}
        height={h}
        rx={4}
        fill="none"
        stroke={GRID}
        strokeWidth={1}
        strokeDasharray="3 3"
      />
    );
  const tone = CELL_TONE[slot.kind];
  const { version } = slot;
  const line1 = y + h * 0.34;
  const line2 = y + h * 0.75;
  return (
    <g data-slot={slot.kind}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={4}
        fill={tone.fill}
        stroke={tone.stroke}
        strokeWidth={tone.width}
        strokeDasharray={tone.dash}
      />
      <text
        x={x + 5}
        y={line1}
        fontSize={L.cellText.small}
        dominantBaseline="middle"
        fill={tone.small}
        className="font-mono"
      >
        {rowName(version.row)}
      </text>
      <text
        x={x + w / 2}
        y={line1}
        fontSize={L.cellText.value}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={tone.text}
        className="font-mono tabular-nums"
      >
        {version.value}
      </text>
      {slot.longReads ? <LongTag x={x + w - 15} y={y + 3} /> : null}
      <text
        x={x + 5}
        y={line2}
        fontSize={L.cellText.small}
        dominantBaseline="middle"
        fill={tone.small}
        className="font-mono tabular-nums"
      >
        {version.xmin}
      </text>
      <text
        x={x + w - 5}
        y={line2}
        fontSize={L.cellText.small}
        textAnchor="end"
        dominantBaseline="middle"
        fill={tone.small}
        className="font-mono tabular-nums"
      >
        {version.xmax ?? 0}
      </text>
    </g>
  );
}

/** InnoDB: each row's clustered index record and the undo records it points back to. */
function UndoChains({
  state,
  layout: L,
  copy,
}: {
  readonly state: StageState;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  return (
    <g>
      <TableBox layout={L} title={copy.innodb.index} legend={copy.innodb.trx} />
      <Label x={L.undo.x(0)} y={L.undoLabelY} size={L.titleSize - 2} anchor="start">
        {copy.innodb.undo}
      </Label>
      {state.rows.map((row) => {
        const y = L.rowY(row.row);
        const mid = y + L.cellH / 2;
        const ends = row.chain.map((_, index) =>
          index === 0 ? { x: L.record.x, w: L.record.w } : { x: L.undo.x(index - 1), w: L.undo.w },
        );
        return (
          <g key={row.row} data-row={rowName(row.row)}>
            <text
              x={L.letterX}
              y={mid}
              fontSize={L.cellText.value}
              fontWeight={700}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={MUTED}
              className="font-mono"
            >
              {rowName(row.row)}
            </text>
            {ends.slice(1).map((end, index) => {
              const from = ends[index] as { x: number; w: number };
              return (
                <path
                  key={index}
                  d={`M${from.x + from.w} ${mid}H${end.x}`}
                  stroke={WIRE}
                  strokeWidth={1.2}
                  fill="none"
                />
              );
            })}
            {row.chain.map((version, index) => {
              const end = ends[index] as { x: number; w: number };
              return (
                <UndoCell
                  key={version.trxId}
                  version={version}
                  x={end.x}
                  y={y}
                  w={end.w}
                  layout={L}
                />
              );
            })}
          </g>
        );
      })}
    </g>
  );
}

function UndoCell({
  version,
  x,
  y,
  w,
  layout: L,
}: {
  readonly version: UndoView;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly layout: Layout;
}) {
  const tone = CELL_TONE[version.kind];
  const h = L.cellH;
  // In a narrow cell with L's tag the value moves left of the tag.
  const tight = version.longReads && w < 40;
  return (
    <g data-undo={version.kind}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={4}
        fill={tone.fill}
        stroke={tone.stroke}
        strokeWidth={tone.width}
        strokeDasharray={tone.dash}
      />
      <text
        x={tight ? x + 9 : x + w / 2}
        y={y + h * 0.35}
        fontSize={L.cellText.value}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={tone.text}
        className="font-mono tabular-nums"
      >
        {version.value}
      </text>
      {version.longReads ? <LongTag x={x + w - 15} y={y + 3} /> : null}
      <text
        x={x + w / 2}
        y={y + h * 0.76}
        fontSize={L.cellText.small}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={tone.small}
        className="font-mono tabular-nums"
      >
        {version.trxId}
      </text>
    </g>
  );
}

/** The model's numbers next to the table: size or history list, dead versions, cleanup, reads. */
function Values({
  run,
  state,
  layout: L,
  copy,
}: {
  readonly run: StageRun;
  readonly state: StageState;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const pg = run.params.db === "postgresql";
  const held = heldCount(state);
  const tone: Tone = held > 0 ? "block" : "on";
  const undoRecords = state.rows.reduce((sum, row) => sum + row.chain.length - 1, 0);
  const row = rowName(0);
  const value = (read: { value: number | null }) => String(read.value ?? "-");
  const cleanup = state.cleanup;
  const lines: { text: string; tone: Tone; key: string }[] = [
    {
      key: "dead",
      text: pg ? copy.dead(state.dead, state.held) : copy.undoCount(undoRecords, held),
      tone: held > 0 ? "block" : "idle",
    },
    pg
      ? {
          key: "cleanup",
          text: cleanup ? copy.vacuumRun(cleanup.tick) : copy.noCleanup.vacuum,
          tone: cleanupHeld(cleanup) ? "block" : "idle",
        }
      : {
          key: "cleanup",
          text: cleanup ? copy.purgeRun(cleanup.tick, cleanup.removed) : copy.noCleanup.purge,
          tone: "idle",
        },
  ];
  return (
    <g>
      {/* The caption sits a little higher than ValueLabel's own, clear of the large digits. */}
      <Label
        x={L.value.x}
        y={L.value.y - L.value.size * 0.68 - L.value.caption * 0.75}
        size={L.value.caption}
      >
        {pg ? copy.pages : copy.hll}
      </Label>
      <ValueLabel
        x={L.value.x}
        y={L.value.y}
        size={L.value.size}
        captionSize={L.value.caption}
        value={pg ? state.pages : state.historyListLength}
        sub={pg ? copy.pagesSub(run.start.pages) : copy.hllSub(state.pages)}
        tone={tone}
      />
      {lines.map((line, index) => (
        <Label
          key={line.key}
          x={L.lines.x}
          y={L.lines.y + index * L.lines.dy}
          size={L.lines.size}
          tone={line.tone}
          mono
        >
          {line.text}
        </Label>
      ))}
      {pg && cleanup ? (
        <Label
          x={L.lines.x}
          y={L.lines.y + 2 * L.lines.dy - 3}
          size={L.lines.size - 2}
          tone={cleanupHeld(cleanup) ? "block" : "idle"}
          mono
        >
          {`${cleanup.removed} removed, ${cleanup.held} are dead but not yet removable`}
        </Label>
      ) : null}
      {state.longRead ? (
        <Label x={L.lines.x} y={L.lines.y + 3 * L.lines.dy} size={L.lines.size} tone="on" mono>
          {copy.longRead(row, value(state.longRead), state.longRead.versionsRead)}
        </Label>
      ) : null}
      <Label x={L.lines.x} y={L.lines.y + 4 * L.lines.dy} size={L.lines.size} tone="on" mono>
        {copy.freshRead(row, value(state.freshRead), state.freshRead.versionsRead)}
      </Label>
    </g>
  );
}

/** The recorded runs: bars of what was measured, in the order it was measured. */
function Observed({
  db,
  layout: L,
  copy,
}: {
  readonly db: Database;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const O = L.observed;
  const bars = observedBars(db);
  const max = Math.max(...bars.map((bar) => bar.value));
  const rows = grouped(Number(measured("postgresql", "bloat", "setup").split(" ")[0]));
  const scale =
    db === "postgresql" ? copy.observedScale.postgresql(rows) : copy.observedScale.mysql;
  const labelOf = (bar: ObservedBar): string => {
    if (db === "postgresql") {
      return copy.bars.postgresql[bar.key as keyof typeof copy.bars.postgresql];
    }
    const labels = copy.bars.mysql;
    if (bar.key === "held") return labels.held(grouped(updateTransactions("hot-row")));
    if (bar.key === "otherHeld") return labels.otherHeld(grouped(updateTransactions("history")));
    return labels[bar.key as "start" | "after1" | "after10" | "otherAfter10"];
  };
  let y = O.y + (O.stacked ? 36 : 22);
  const items: ReactNode[] = [];
  for (const bar of bars) {
    const isHeld = bar.key === "held" || bar.key === "otherHeld";
    const barY = O.stacked ? y + 15 : y;
    const w = Math.max(1.5, (bar.value / max) * O.barW);
    items.push(
      <g key={bar.key} data-observed={bar.key}>
        <Label x={O.labelX} y={y} size={O.size} anchor="start" tone={isHeld ? "block" : "idle"}>
          {labelOf(bar)}
        </Label>
        <rect
          x={O.barX}
          y={barY - 5}
          width={w}
          height={10}
          rx={2}
          fill={isHeld ? STATE.block.strong : WIRE}
          stroke="none"
        />
        <Label
          x={O.barX + w + 7}
          y={barY}
          size={O.size}
          anchor="start"
          tone={isHeld ? "block" : "on"}
          mono
        >
          {grouped(bar.value)}
        </Label>
      </g>,
    );
    y += O.rowH;
    if (bar.vacuum) {
      const noteY = O.stacked ? y - 6 : y;
      items.push(
        <Label
          key={`${bar.key}-vacuum`}
          x={O.barX}
          y={noteY}
          size={O.noteSize}
          anchor="start"
          tone={bar.vacuum.held > 0 ? "block" : "idle"}
          mono
        >
          {copy.vacuumNote(bar.vacuum.removed, bar.vacuum.held)}
        </Label>,
      );
      y += O.noteH;
    }
  }
  if (db === "mysql") {
    const bytes = innodbTableBytes();
    items.push(
      <Label key="file" x={O.barX} y={O.stacked ? y - 6 : y} size={O.noteSize} anchor="start" mono>
        {copy.tableFile(grouped(bytes.held))}
      </Label>,
    );
  }
  return (
    <g>
      <Label x={O.labelX} y={O.y} size={O.size} anchor="start" tone="on" weight={600} mono>
        {copy.observed(engineName(db))}
      </Label>
      <Label
        x={O.stacked ? O.labelX : O.barX}
        y={O.stacked ? O.y + 16 : O.y}
        size={O.size - 1}
        anchor="start"
      >
        {scale}
      </Label>
      {items}
    </g>
  );
}
