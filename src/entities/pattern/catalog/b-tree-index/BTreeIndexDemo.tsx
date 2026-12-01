import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

import { COPY, SQL } from "@/entities/pattern/catalog/b-tree-index/copy";
import type {
  Database,
  InsertOrder,
  PageView,
  Query,
  Structure,
} from "@/entities/pattern/catalog/b-tree-index/simulation";
import {
  cellKey,
  customerOf,
  DATABASES,
  DEFAULT_STAGE,
  engineName,
  INSERT_ORDERS,
  insertRun,
  observedLeaves,
  observedReads,
  OPERATIONS,
  pageKey,
  recordedPerCustomer,
  recordedRows,
  selectRun,
  selectState,
  simParams,
  splitsUpTo,
  STAGE_QUERIES,
  type CellState,
  type InsertRun,
  type Operation,
  type ReadStep,
  type SelectRun,
  type SelectState,
  type StageParams,
} from "@/entities/pattern/catalog/b-tree-index/stage";
import { VERIFIED } from "@/entities/pattern/catalog/b-tree-index/verifiedRuns";
import { patternPath } from "@/entities/pattern/model/pattern";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, StepBadge, ValueLabel } from "@/shared/sim/diagram";
import {
  FAINT,
  GRID,
  INK,
  MUTED,
  PAPER,
  ROLE_FILL,
  STATE,
  WIRE,
  type Role,
  type Tone,
} from "@/shared/sim/palette";
import { ChoiceControl, ControlColumn, ControlColumns, InfoTip } from "@/shared/sim/panel";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** One page read per READ_MS, one insert per INSERT_MS; the +0.5 s button moves less than one. */
const READ_MS = 700;
const INSERT_MS = 450;

type Copy = (typeof COPY)[keyof typeof COPY];

/* ---------- Layout ---------- */

/** A key slot: its size and whether a page stacks its slots top to bottom. */
interface Slot {
  readonly w: number;
  readonly h: number;
  readonly vertical: boolean;
  /** One line "a,b" instead of a above b. */
  readonly join?: boolean;
}

/** Where one B-tree is drawn: inner pages in rows, leaves in a row or in columns. */
interface TreeGeom {
  readonly titleY: number;
  /** Top of the root row when the tree has `levels` levels; leaves stay on one row. */
  readonly top: number;
  readonly gap: number;
  readonly levels: number;
  readonly inner: Slot;
  readonly leaf: Slot;
  /** Leaf pitch and the span leaves are centred in. */
  readonly pitch: number;
  readonly minX: number;
  readonly maxX: number;
  readonly font: { readonly top: number; readonly bottom: number };
}

interface Layout {
  readonly width: number;
  readonly height: number;
  readonly narrow: boolean;
  readonly sql: {
    readonly x: number;
    readonly y: number;
    readonly dy: number;
    readonly size: number;
  };
  readonly model: { readonly x: number; readonly y: number; readonly anchor: "start" | "end" };
  readonly caption: number;
  readonly strip: {
    readonly x: number;
    readonly y: number;
    readonly r: number;
    readonly pitch: number;
    readonly captionY: number;
    readonly labels: boolean;
  };
  readonly index: TreeGeom;
  readonly table: TreeGeom;
  readonly values: {
    readonly pages: { readonly x: number; readonly y: number };
    readonly rows: { readonly x: number; readonly y: number };
    readonly size: number;
    readonly captionSize: number;
    readonly notesY: number;
    readonly notesX: number;
    readonly notesDy: number;
  };
  readonly observed: ObservedGeom;
}

interface ObservedGeom {
  readonly y: number;
  readonly stacked: boolean;
  readonly rowH: number;
  readonly labelX: number;
  readonly barX: number;
  readonly barW: number;
  readonly size: number;
}

const pageW = (slot: Slot, capacity: number) =>
  slot.vertical ? slot.w + 4 : capacity * slot.w + 4;
const pageH = (slot: Slot, capacity: number) =>
  slot.vertical ? capacity * slot.h + 4 : slot.h + 4;

function treeHeight(geom: TreeGeom, capacity: number) {
  return (geom.levels - 1) * (pageH(geom.inner, capacity) + geom.gap) + pageH(geom.leaf, capacity);
}

/** Rows of the observed strip for a view. */
const observedRows = (operation: Operation) => (operation === "select" ? 6 : 2);

function wideLayout(stage: StageParams): Layout {
  const pg = stage.db === "postgresql";
  if (stage.operation === "insert") {
    const tree: TreeGeom = {
      titleY: 92,
      top: 106,
      gap: 18,
      levels: 3,
      inner: { w: 16, h: 26, vertical: false },
      leaf: { w: 16, h: 26, vertical: false },
      pitch: 72,
      minX: 16,
      maxX: 876,
      font: { top: 9, bottom: 0 },
    };
    const bottom = tree.top + treeHeight(tree, 4);
    const observedY = bottom + 40;
    return {
      width: 1000,
      height: observedY + 24 + observedRows("insert") * 20 + 8,
      narrow: false,
      sql: { x: 20, y: 16, dy: 0, size: 13 },
      model: { x: 980, y: 16, anchor: "end" },
      caption: 11,
      strip: { x: 31, y: 54, r: 11, pitch: 26, captionY: 54, labels: false },
      index: tree,
      table: tree,
      values: {
        pages: { x: 935, y: 140 },
        rows: { x: 935, y: 140 },
        size: 40,
        captionSize: 12,
        notesY: 200,
        notesX: 935,
        notesDy: 17,
      },
      observed: {
        y: observedY,
        stacked: false,
        rowH: 20,
        labelX: 20,
        barX: 330,
        barW: 460,
        size: 12,
      },
    };
  }
  const index: TreeGeom = {
    titleY: 100,
    top: 112,
    gap: 16,
    levels: 3,
    inner: { w: 24, h: 32, vertical: false },
    leaf: { w: 24, h: 32, vertical: false },
    pitch: 106,
    minX: 20,
    maxX: 762,
    font: { top: 11, bottom: 9 },
  };
  const indexBottom = index.top + treeHeight(index, 4);
  const tableTop = indexBottom + 34;
  const table: TreeGeom = pg
    ? { ...index, titleY: tableTop - 12, top: tableTop - 2 * (36 + 16), levels: 3, pitch: 120 }
    : { ...index, titleY: tableTop - 12, top: tableTop, pitch: 106, maxX: 980 };
  const tableBottom = pg ? tableTop + 36 + 22 : table.top + treeHeight(table, 4);
  const observedY = tableBottom + 36;
  return {
    width: 1000,
    height: observedY + 24 + observedRows("select") * 18 + 6,
    narrow: false,
    sql: { x: 20, y: 12, dy: 0, size: 13 },
    model: { x: 980, y: 12, anchor: "end" },
    caption: 10.5,
    strip: { x: 31, y: 58, r: 10, pitch: 48, captionY: 31, labels: true },
    index,
    table,
    values: {
      pages: { x: 880, y: 134 },
      rows: { x: 880, y: 228 },
      size: 40,
      captionSize: 12,
      notesY: indexBottom + 28,
      notesX: 880,
      notesDy: 16,
    },
    observed: {
      y: observedY,
      stacked: false,
      rowH: 18,
      labelX: 20,
      barX: 380,
      barW: 440,
      size: 11.5,
    },
  };
}

function narrowLayout(stage: StageParams, sqlLines: number): Layout {
  const pg = stage.db === "postgresql";
  const sqlBottom = 14 + (sqlLines - 1) * 15;
  const modelY = sqlBottom + 18;
  if (stage.operation === "insert") {
    const stripY = modelY + 28;
    const tree: TreeGeom = {
      titleY: stripY + 25 + 36,
      top: stripY + 25 + 50,
      gap: 16,
      levels: 3,
      inner: { w: 17, h: 20, vertical: false },
      leaf: { w: 22, h: 16, vertical: true },
      pitch: 32,
      minX: 8,
      maxX: 392,
      font: { top: 9.5, bottom: 0 },
    };
    const bottom = tree.top + treeHeight(tree, 4);
    const valueY = bottom + 58;
    const observedY = valueY + 64;
    return {
      width: 400,
      height: observedY + 30 + observedRows("insert") * 34,
      narrow: true,
      sql: { x: 8, y: 14, dy: 15, size: 10.5 },
      model: { x: 8, y: modelY, anchor: "start" },
      caption: 9.5,
      strip: { x: 18, y: stripY, r: 10, pitch: 25, captionY: stripY, labels: false },
      index: tree,
      table: tree,
      values: {
        pages: { x: 110, y: valueY },
        rows: { x: 110, y: valueY },
        size: 32,
        captionSize: 10.5,
        notesY: valueY - 18,
        notesX: 290,
        notesDy: 16,
      },
      observed: {
        y: observedY,
        stacked: true,
        rowH: 34,
        labelX: 8,
        barX: 8,
        barW: 270,
        size: 10.5,
      },
    };
  }
  const stripY = modelY + 44;
  const index: TreeGeom = {
    titleY: stripY + 42,
    top: stripY + 56,
    gap: 16,
    levels: 3,
    inner: { w: 24, h: 32, vertical: false },
    leaf: { w: 40, h: 20, vertical: true, join: true },
    pitch: 48,
    minX: 8,
    maxX: 392,
    font: { top: 10.5, bottom: 9 },
  };
  const indexBottom = index.top + treeHeight(index, 4);
  const tableTop = indexBottom + 36;
  const table: TreeGeom = pg
    ? {
        ...index,
        titleY: tableTop - 12,
        top: tableTop - 2 * (pageH(index.inner, 4) + 16),
        pitch: 64,
      }
    : { ...index, titleY: tableTop - 12, top: tableTop };
  const tableBottom = pg ? tableTop + pageH(index.leaf, 4) + 20 : table.top + treeHeight(table, 4);
  const valueY = tableBottom + 54;
  const notesY = valueY + 46;
  const observedY = notesY + 2 * 15 + 30;
  return {
    width: 400,
    height: observedY + 30 + observedRows("select") * 34,
    narrow: true,
    sql: { x: 8, y: 14, dy: 15, size: 10.5 },
    model: { x: 8, y: modelY, anchor: "start" },
    caption: 9.5,
    strip: { x: 17, y: stripY, r: 9, pitch: 44, captionY: stripY - 22, labels: true },
    index,
    table,
    values: {
      pages: { x: 105, y: valueY },
      rows: { x: 295, y: valueY },
      size: 32,
      captionSize: 10.5,
      notesY,
      notesX: 200,
      notesDy: 15,
    },
    observed: {
      y: observedY,
      stacked: true,
      rowH: 34,
      labelX: 8,
      barX: 8,
      barW: 260,
      size: 10.5,
    },
  };
}

/* ---------- Placing a tree ---------- */

interface Placed {
  readonly view: PageView;
  readonly level: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly slot: Slot;
  /** Indexes of the children in the next level. */
  readonly children: readonly number[];
}

/**
 * Leaves sit on the bottom row, `pitch` apart and centred in [minX, maxX] for `leafSlots` leaves;
 * each inner page centres over its children (a page with k keys has k + 1 consecutive children)
 * and is pushed aside when it would overlap its neighbour.
 */
function placeTree(
  levels: readonly PageView[][],
  geom: TreeGeom,
  capacity: number,
  leafSlots: number,
): Placed[][] {
  const height = levels.length;
  const innerH = pageH(geom.inner, capacity);
  const leafY = geom.top + (geom.levels - 1) * (innerH + geom.gap);
  const yOf = (level: number) =>
    level === height - 1 ? leafY : leafY - (height - 1 - level) * (innerH + geom.gap);
  const leaves = levels[height - 1] ?? [];
  const lw = pageW(geom.leaf, capacity);
  const span = leafSlots * geom.pitch - (geom.pitch - lw);
  const start = geom.minX + Math.max(0, (geom.maxX - geom.minX - span) / 2);
  const placed: Placed[][] = [];
  placed[height - 1] = leaves.map((view, i) => ({
    view,
    level: height - 1,
    x: start + i * geom.pitch,
    y: leafY,
    w: lw,
    h: pageH(geom.leaf, capacity),
    slot: geom.leaf,
    children: [],
  }));
  for (let level = height - 2; level >= 0; level -= 1) {
    const below = placed[level + 1] ?? [];
    let next = 0;
    const w = pageW(geom.inner, capacity);
    const row = (levels[level] ?? []).map((view): Placed => {
      const children = view.keys.map((_, i) => next + i).concat(next + view.keys.length);
      next += view.keys.length + 1;
      const first = below[children[0] ?? 0];
      const last = below[children.at(-1) ?? 0];
      const center = first && last ? (first.x + last.x + last.w) / 2 : geom.minX + w / 2;
      return {
        view,
        level,
        x: center - w / 2,
        y: yOf(level),
        w,
        h: innerH,
        slot: geom.inner,
        children,
      };
    });
    // Keep neighbours apart, then pull back inside the right edge.
    for (let i = 0; i < row.length; i += 1) {
      const page = row[i] as Placed;
      const previous = row[i - 1];
      const min = previous ? previous.x + previous.w + 8 : geom.minX;
      row[i] = { ...page, x: Math.max(page.x, min) };
    }
    for (let i = row.length - 1; i >= 0; i -= 1) {
      const page = row[i] as Placed;
      const following = row[i + 1];
      const max = following ? following.x - 8 - page.w : geom.maxX - page.w;
      row[i] = { ...page, x: Math.min(page.x, max) };
    }
    placed[level] = row;
  }
  return placed;
}

/* ---------- Pieces ---------- */

type CellLook = CellState | "empty" | "absent";

const CELL: Record<
  Exclude<CellLook, "empty">,
  { fill: string; stroke: string; width: number; top: string; bottom: string; dash?: string }
> = {
  none: { fill: PAPER, stroke: WIRE, width: 1, top: MUTED, bottom: FAINT },
  match: { fill: PAPER, stroke: INK, width: 1.6, top: INK, bottom: MUTED },
  filtered: {
    fill: STATE.block.soft,
    stroke: STATE.block.strong,
    width: 1.4,
    top: STATE.block.ink,
    bottom: STATE.block.ink,
  },
  absent: { fill: "none", stroke: GRID, width: 1, top: FAINT, bottom: FAINT, dash: "3 3" },
};

function Cell({
  x,
  y,
  w,
  h,
  top,
  bottom,
  look,
  font,
  join = false,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly top: string | null;
  readonly bottom: string | null;
  readonly look: CellLook;
  readonly font: TreeGeom["font"];
  readonly join?: boolean;
}) {
  if (look === "empty" || top === null)
    return (
      <rect
        data-cell="empty"
        x={x}
        y={y}
        width={w}
        height={h}
        rx={3}
        fill="none"
        stroke={GRID}
        strokeWidth={1}
        strokeDasharray="3 3"
      />
    );
  const tone = CELL[look];
  const twoLine = !join && bottom !== null && font.bottom > 0;
  const text = join && bottom !== null ? `${top},${bottom}` : top;
  return (
    <g data-cell={look}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={3}
        fill={tone.fill}
        stroke={tone.stroke}
        strokeWidth={tone.width}
        strokeDasharray={tone.dash}
      />
      <text
        x={x + w / 2}
        y={twoLine ? y + h * 0.32 : y + h / 2 + 0.5}
        fontSize={font.top}
        fontWeight={join ? 600 : 700}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={tone.top}
        className="font-mono tabular-nums"
      >
        {text}
      </text>
      {twoLine ? (
        <text
          x={x + w / 2}
          y={y + h * 0.75}
          fontSize={font.bottom}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={tone.bottom}
          className="font-mono tabular-nums"
        >
          {bottom}
        </text>
      ) : null}
    </g>
  );
}

/** How a page looks: untouched, read, being read now, or written by the current insert. */
interface PageLook {
  readonly read: boolean;
  readonly current: boolean;
  readonly tone?: Tone;
  readonly repeat?: number;
  readonly absent?: boolean;
}

function PageBox({
  page,
  role,
  look,
  capacity,
  cells,
  font,
}: {
  readonly page: Placed;
  readonly role: Role;
  readonly look: PageLook;
  readonly capacity: number;
  readonly cells: readonly { top: string | null; bottom: string | null; look: CellLook }[];
  readonly font: TreeGeom["font"];
}) {
  const { x, y, w, h, slot } = page;
  const state = look.tone === "block" ? STATE.block : null;
  const stroke = look.absent ? GRID : state ? state.strong : look.read ? INK : WIRE;
  return (
    <g data-page={`${page.level}:${page.view.id}`} data-read={look.read || undefined}>
      {look.current ? (
        <rect
          data-ring
          x={x - 4}
          y={y - 4}
          width={w + 8}
          height={h + 8}
          rx={7}
          fill="none"
          stroke={state ? state.strong : INK}
          strokeWidth={1.4}
        />
      ) : null}
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={4}
        fill={look.absent ? "none" : state ? state.soft : ROLE_FILL[role]}
        stroke={stroke}
        strokeWidth={look.read || state ? 1.6 : 1}
        strokeDasharray={look.absent ? "4 3" : undefined}
      />
      {Array.from({ length: capacity }, (_, i) => {
        const cell = cells[i];
        const cx = slot.vertical ? x + 3 : x + 3 + i * slot.w;
        const cy = slot.vertical ? y + 3 + i * slot.h : y + 3;
        return (
          <Cell
            key={i}
            x={cx}
            y={cy}
            w={slot.w - 2}
            h={slot.h - 2}
            top={cell?.top ?? null}
            bottom={cell?.bottom ?? null}
            look={cell?.look ?? "empty"}
            font={font}
            join={slot.join}
          />
        );
      })}
      {look.repeat && look.repeat > 1 ? (
        <Label x={x + w + 6} y={y + h / 2} size={font.top - 1} anchor="start" tone="on" mono>
          {`×${look.repeat}`}
        </Label>
      ) : null}
    </g>
  );
}

/** Lines from each inner page to its children, and the links between neighbouring leaves. */
function TreeEdges({
  placed,
  readPages,
  structure,
}: {
  readonly placed: readonly Placed[][];
  readonly readPages: Readonly<Record<string, number>>;
  readonly structure: Structure;
}) {
  const read = (page: Placed) => (readPages[pageKey(structure, page.view.id)] ?? 0) > 0;
  const leaves = placed.at(-1) ?? [];
  return (
    <g>
      {placed.slice(0, -1).flatMap((row, level) =>
        row.flatMap((parent) =>
          parent.children.map((childIndex, i) => {
            const child = placed[level + 1]?.[childIndex];
            if (!child) return null;
            const fromX = parent.x + ((i + 0.5) / parent.children.length) * parent.w;
            const on = read(parent) && read(child);
            return (
              <path
                key={`${parent.view.id}-${child.view.id}`}
                d={`M${fromX} ${parent.y + parent.h}L${child.x + child.w / 2} ${child.y}`}
                stroke={on ? INK : WIRE}
                strokeWidth={on ? 1.6 : 1}
                fill="none"
              />
            );
          }),
        ),
      )}
      {leaves.slice(1).map((leaf, i) => {
        const left = leaves[i] as Placed;
        const y = leaf.slot.vertical ? leaf.y + 10 : leaf.y + leaf.h / 2;
        const on = read(left) && read(leaf);
        return (
          <path
            key={`link-${leaf.view.id}`}
            d={`M${left.x + left.w} ${y}H${leaf.x}`}
            stroke={on ? INK : WIRE}
            strokeWidth={on ? 1.6 : 1}
            fill="none"
          />
        );
      })}
    </g>
  );
}

/** ValueLabel with its caption a little higher, clear of the large digits at every size. */
function BigValue({
  caption,
  ...value
}: Parameters<typeof ValueLabel>[0] & { readonly caption: string }) {
  const size = value.size ?? 36;
  const captionSize = value.captionSize ?? 13;
  return (
    <g>
      <Label x={value.x} y={value.y - size * 0.62 - captionSize * 0.7 - 4} size={captionSize}>
        {caption}
      </Label>
      <ValueLabel {...value} />
    </g>
  );
}

/* ---------- Demo ---------- */

const grouped = (value: number) => value.toLocaleString("en-US");

export function BTreeIndexDemo() {
  const copy = COPY[useLocale()];
  const [stage, setStage] = useState<StageParams>(DEFAULT_STAGE);
  const [elapsed, setElapsed] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const stageWidth = useStageWidth(diagramRef);
  const narrow = stageWidth < 640;
  // Below this the three control columns are too narrow for the product names and the
  // ChoiceControl header (label, then config name), so the query or insert column takes a row.
  const twoRows = stageWidth < 900;

  const select = stage.operation === "select";
  const sel = select ? selectRun(simParams(stage)) : null;
  const ins = select ? null : insertRun(simParams(stage));
  const total = sel ? sel.steps.length : (ins?.steps.length ?? 0);
  const eventMs = select ? READ_MS : INSERT_MS;
  const cursor = Math.min(total, Math.floor(elapsed / eventMs));
  const state = sel ? selectState(sel, cursor) : null;

  const status: StageStatus = sel
    ? {
        text: copy.status.select(cursor, total),
        tone: sel.fullScan && cursor > 0 ? "block" : "ok",
      }
    : { text: copy.status.insert(cursor, total), tone: "ok" };

  // Reads are discrete: frame time accumulates until it crosses the next read.
  useStageClock(
    (ms) => setElapsed((value) => Math.min(total * eventMs, value + ms)),
    elapsed,
    status,
  );

  /** Every control replays the model from the start. */
  const restart = (change: Partial<StageParams>) => {
    setStage((current) => ({ ...current, ...change }));
    setElapsed(0);
  };

  const sqlLines = select ? SQL[stage.query].length : 2;
  const L = narrow ? narrowLayout(stage, sqlLines) : wideLayout(stage);
  const pg = stage.db === "postgresql";
  const pgImage = VERIFIED.versions.postgresql.image;
  const mysqlImage = VERIFIED.versions.mysql.image;

  return (
    <section aria-label={copy.title} className="grid w-full gap-5 text-slate-900">
      <div
        ref={diagramRef}
        className="mx-auto w-full max-w-[1100px]"
        data-cursor={cursor}
        data-total={total}
      >
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {sel && state ? (
            <SelectView sel={sel} state={state} layout={L} copy={copy} />
          ) : ins ? (
            <InsertView run={ins} cursor={cursor} layout={L} copy={copy} />
          ) : null}
          <Observed stage={stage} layout={L} copy={copy} />
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="border-t border-slate-300/70 pt-4">
          <ControlColumns
            template={
              twoRows
                ? "minmax(0,1fr) minmax(0,1fr)"
                : "minmax(0,1fr) minmax(0,0.7fr) minmax(0,1.9fr)"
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
            <ControlColumn title={copy.operationTitle} restarts>
              <ChoiceControl<Operation>
                label={copy.operation}
                value={stage.operation}
                options={OPERATIONS.map((operation) => ({
                  value: operation,
                  label: <span className="font-mono text-[11px]">{operation.toUpperCase()}</span>,
                }))}
                onChange={(operation) => restart({ operation })}
              />
            </ControlColumn>
            {select ? (
              <ControlColumn
                title={copy.queryTitle}
                restarts
                className={twoRows ? "sm:col-span-2" : undefined}
              >
                <ChoiceControl<Query>
                  label={copy.query}
                  param="orders_customer_created"
                  tip={copy.queryTip}
                  value={stage.query}
                  options={STAGE_QUERIES.map((query) => ({
                    value: query,
                    label: <span className="font-mono text-[11px]">{copy.queries[query]}</span>,
                  }))}
                  onChange={(query) => restart({ query })}
                />
              </ControlColumn>
            ) : (
              <ControlColumn
                title={copy.insertTitle}
                restarts
                className={twoRows ? "sm:col-span-2" : undefined}
              >
                <ChoiceControl<InsertOrder>
                  label={copy.order}
                  param={pg ? "ORDER BY random()" : "ORDER BY RAND()"}
                  tip={copy.orderTip}
                  value={stage.order}
                  options={INSERT_ORDERS.map((order) => ({
                    value: order,
                    label: copy.orders[order],
                  }))}
                  onChange={(order) => restart({ order })}
                />
              </ControlColumn>
            )}
          </ControlColumns>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px]">
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
              {copy.recorded(VERIFIED.date, pgImage, mysqlImage)}
              <InfoTip text={copy.recordedTip} />
            </p>
            <p className="inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-500">
              <span>{copy.related}</span>
              <Link
                to={patternPath({ slug: "gap-lock", kind: "concept" })}
                className="text-slate-800 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-800"
              >
                {copy.links["gap-lock"]}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- SELECT ---------- */

function levelName(step: ReadStep, height: number, copy: Copy): string {
  if (step.structure === "table") return copy.levels.heap(step.pageId);
  if (step.level === 0 && height > 1) return copy.levels.root;
  if (step.level === height - 1) return copy.levels.leaf;
  return copy.levels.inner;
}

function SelectView({
  sel,
  state,
  layout: L,
  copy,
}: {
  readonly sel: SelectRun;
  readonly state: SelectState;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const { params } = sel;
  const pg = params.db === "postgresql";
  const capacity = params.maxKeysPerPage;
  const noIndex = params.query === "no-index";
  const sql = SQL[params.query];
  const indexPlaced = placeTree(sel.index, L.index, capacity, 7);
  const tablePlaced = pg
    ? [
        sel.heap.map((page, i): Placed => ({
          view: { id: page.id, leaf: true, keys: page.rows.map(String) },
          level: 0,
          x: L.table.minX + i * L.table.pitch,
          y: L.table.top + 2 * (pageH(L.table.inner, capacity) + L.table.gap),
          w: pageW(L.table.leaf, capacity),
          h: pageH(L.table.leaf, capacity),
          slot: L.table.leaf,
          children: [],
        })),
      ]
    : placeTree(sel.primary, L.table, capacity, 8);
  const tableStructure: Structure = pg ? "table" : "primary";
  const current = state.current;
  const scanTone: Tone = sel.fullScan ? "block" : "on";

  const pageLook = (structure: Structure, page: Placed): PageLook => {
    const reads = state.reads[pageKey(structure, page.view.id)] ?? 0;
    const isCurrent =
      current !== null && current.structure === structure && current.pageId === page.view.id;
    return {
      read: reads > 0,
      current: isCurrent,
      repeat: reads,
      absent: structure === "index" && noIndex,
    };
  };

  const indexCells = (page: Placed) =>
    page.view.keys.map((key) => {
      const [customer, created] = key.split(":");
      const look: CellLook = noIndex
        ? "absent"
        : (state.cells[cellKey("index", page.view.id, key)] ?? "none");
      return { top: customer ?? "", bottom: created ?? "", look };
    });
  const tableCells = (page: Placed) =>
    page.view.keys.map((key) => {
      const id = Number(key.split(":").at(-1));
      const leaf = pg || page.level === tablePlaced.length - 1;
      return {
        top: String(id),
        bottom: leaf ? String(customerOf(params, id)) : null,
        look: state.cells[cellKey(tableStructure, page.view.id, key)] ?? ("none" as CellLook),
      };
    });

  const notes: { text: string; tone: Tone }[] = [];
  if (params.query === "created-only") notes.push({ text: copy.notes.leftmost, tone: "block" });
  if (noIndex) notes.push({ text: copy.notes.noIndex, tone: "block" });
  if (sel.run.ordered) notes.push({ text: copy.notes.ordered, tone: "on" });
  if (params.query === "customer-covering") notes.push({ text: copy.notes.covering, tone: "on" });
  if (!pg && !sel.fullScan && params.query !== "customer-covering")
    notes.push({ text: copy.notes.lookups, tone: "on" });

  const S = L.strip;
  const pitch = L.narrow
    ? Math.min(S.pitch, (L.width - 2 * S.x) / Math.max(1, sel.steps.length - 1))
    : S.pitch;
  const badgeX = (n: number) => S.x + (n - 1) * pitch;
  const labels = S.labels && pitch >= 40;

  return (
    <g>
      {/* The statement and the model's scale */}
      {L.narrow ? (
        sql.map((line, i) => (
          <Label
            key={i}
            x={L.sql.x}
            y={L.sql.y + i * L.sql.dy}
            size={L.sql.size}
            anchor="start"
            tone="on"
            weight={600}
            mono
          >
            {line}
          </Label>
        ))
      ) : (
        <Label x={L.sql.x} y={L.sql.y} size={L.sql.size} anchor="start" tone="on" weight={600} mono>
          {sql.join(" ")}
        </Label>
      )}
      <Label x={L.model.x} y={L.model.y} size={L.caption} anchor={L.model.anchor}>
        {copy.model(sel.rows, capacity)}
      </Label>

      {/* Page reads in order */}
      <path
        d={`M${badgeX(1)} ${S.y}H${badgeX(sel.steps.length)}`}
        stroke={WIRE}
        strokeWidth={1.2}
        fill="none"
      />
      {sel.segments.map((segment, i) => (
        <Label
          key={i}
          x={badgeX(segment.first) - S.r}
          y={S.captionY}
          size={L.caption}
          anchor="start"
          tone={state.cursor >= segment.first ? "on" : "idle"}
          mono
        >
          {segment.lookup !== null
            ? copy.segments.lookup(segment.lookup)
            : copy.segments[segment.structure]}
        </Label>
      ))}
      {sel.steps.map((step) => {
        const done = step.n <= state.cursor;
        const tone: Tone = !done ? "idle" : step.structure === "index" ? "on" : scanTone;
        const x = badgeX(step.n);
        const height = step.structure === "index" ? sel.index.length : sel.primary.length;
        return (
          <g key={step.n} data-read={step.structure}>
            {step.n === state.cursor ? (
              <circle cx={x} cy={S.y} r={S.r + 4} fill="none" stroke={INK} strokeWidth={1.4} />
            ) : null}
            <StepBadge x={x} y={S.y} n={step.n} r={S.r} tone={tone} />
            {labels ? (
              // Under the current-read ring, not at StepBadge's own label distance.
              <Label x={x} y={S.y + S.r + 15} size={L.caption} tone={done ? "on" : "idle"}>
                {levelName(step, height, copy)}
              </Label>
            ) : null}
          </g>
        );
      })}

      {/* The secondary index */}
      <Label
        x={L.index.minX}
        y={L.index.titleY}
        size={L.caption + 1}
        anchor="start"
        tone={noIndex ? "block" : "on"}
        weight={700}
        mono
      >
        {noIndex ? `${copy.noIndex}  ${copy.index}` : copy.index}
      </Label>
      <TreeEdges placed={indexPlaced} readPages={state.reads} structure="index" />
      {indexPlaced.flat().map((page) => (
        <PageBox
          key={`i${page.view.id}`}
          page={page}
          role="queue"
          look={pageLook("index", page)}
          capacity={capacity}
          cells={indexCells(page)}
          font={L.index.font}
        />
      ))}

      {/* The table: heap pages, or the primary key tree that holds the rows */}
      <Label
        x={L.table.minX}
        y={L.table.titleY}
        size={L.caption + 1}
        anchor="start"
        tone="on"
        weight={700}
        mono
      >
        {pg ? copy.heap : copy.primary}
        <tspan fill={MUTED} fontWeight={400} fontSize={L.caption}>
          {"  id, customer_id"}
        </tspan>
      </Label>
      {pg ? null : <TreeEdges placed={tablePlaced} readPages={state.reads} structure="primary" />}
      {tablePlaced.flat().map((page) => {
        const look = pageLook(tableStructure, page);
        return (
          <g key={`t${page.view.id}`}>
            <PageBox
              page={page}
              role="store"
              look={look}
              capacity={capacity}
              cells={tableCells(page)}
              font={L.table.font}
            />
            {pg ? (
              <Label
                x={page.x + page.w / 2}
                y={page.y + page.h + 15}
                size={L.caption}
                tone={look.read ? "on" : "idle"}
                mono
              >
                {copy.heapPage(page.view.id)}
              </Label>
            ) : null}
          </g>
        );
      })}

      {/* The two numbers that matter */}
      <BigValue
        x={L.values.pages.x}
        y={L.values.pages.y}
        size={L.values.size}
        captionSize={L.values.captionSize}
        caption={copy.pages}
        value={state.indexPages + state.tablePages}
        sub={(pg ? copy.pagesSub.postgresql : copy.pagesSub.mysql)(
          state.indexPages,
          state.tablePages,
        )}
        tone={sel.fullScan && state.cursor > 0 ? "block" : "on"}
      />
      <BigValue
        x={L.values.rows.x}
        y={L.values.rows.y}
        size={L.values.size}
        captionSize={L.values.captionSize}
        caption={copy.rows}
        value={state.examined}
        sub={copy.rowsSub(state.returned)}
        tone={sel.fullScan && state.cursor > 0 ? "block" : "on"}
      />
      {notes.map((note, i) => (
        <Label
          key={note.text}
          x={L.values.notesX}
          y={L.values.notesY + i * L.values.notesDy}
          size={L.caption + 0.5}
          tone={note.tone}
          weight={note.tone === "block" ? 700 : 500}
        >
          {note.text}
        </Label>
      ))}
    </g>
  );
}

/* ---------- INSERT ---------- */

function InsertView({
  run,
  cursor,
  layout: L,
  copy,
}: {
  readonly run: InsertRun;
  readonly cursor: number;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const { params } = run;
  const capacity = params.maxKeysPerPage;
  const step = cursor > 0 ? run.steps[cursor - 1] : undefined;
  const placed = step ? placeTree(step.levels, L.table, capacity, 12) : [];
  const written = new Set(step?.written ?? []);
  const splits = splitsUpTo(run, cursor);
  const S = L.strip;
  const perRow = L.narrow ? 15 : run.ids.length;
  const chipW = S.pitch - 4;
  const chipH = L.narrow ? 18 : 20;
  const chipAt = (i: number) => ({
    x: S.x - chipW / 2 + (i % perRow) * S.pitch,
    y: S.y - chipH / 2 + Math.floor(i / perRow) * (chipH + 8),
  });
  const reads: Record<string, number> = {};
  for (const page of placed.flat()) reads[pageKey("primary", page.view.id)] = 1;

  return (
    <g>
      <Label x={L.sql.x} y={L.sql.y} size={L.sql.size} anchor="start" tone="on" weight={600} mono>
        {copy.insertSql}
      </Label>
      <Label
        x={L.narrow ? L.sql.x : L.sql.x + 170}
        y={L.narrow ? L.sql.y + L.sql.dy : L.sql.y}
        size={L.sql.size - 1}
        anchor="start"
        tone="on"
      >
        {copy.insertKeys[params.insertOrder]}
      </Label>
      <Label x={L.model.x} y={L.model.y} size={L.caption} anchor={L.model.anchor}>
        {copy.insertModel(run.ids.length, capacity)}
      </Label>

      {/* Keys in insert order; a split turns the key amber */}
      {run.steps.map((item, i) => {
        const { x, y } = chipAt(i);
        const done = item.n <= cursor;
        const split = done && item.splits > 0;
        return (
          <g key={item.n} data-key={item.id} data-split={split || undefined}>
            {item.n === cursor ? (
              <rect
                x={x - 3}
                y={y - 3}
                width={chipW + 6}
                height={chipH + 6}
                rx={6}
                fill="none"
                stroke={split ? STATE.block.strong : INK}
                strokeWidth={1.4}
              />
            ) : null}
            <rect
              x={x}
              y={y}
              width={chipW}
              height={chipH}
              rx={4}
              fill={split ? STATE.block.soft : PAPER}
              stroke={split ? STATE.block.strong : done ? INK : GRID}
              strokeWidth={done ? 1.4 : 1}
            />
            <text
              x={x + chipW / 2}
              y={y + chipH / 2 + 0.5}
              fontSize={L.narrow ? 9.5 : 10.5}
              fontWeight={done ? 700 : 500}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={split ? STATE.block.ink : done ? INK : FAINT}
              className="font-mono tabular-nums"
            >
              {item.id}
            </text>
          </g>
        );
      })}

      <Label
        x={L.table.minX}
        y={L.table.titleY}
        size={L.caption + 1}
        anchor="start"
        tone="on"
        weight={700}
        mono
      >
        {copy.primaryInsert}
      </Label>
      <TreeEdges placed={placed} readPages={reads} structure="primary" />
      {placed.flat().map((page) => (
        <PageBox
          key={page.view.id}
          page={page}
          role="store"
          look={{
            read: false,
            current: written.has(page.view.id),
            tone: written.has(page.view.id) && (step?.splits ?? 0) > 0 ? "block" : undefined,
          }}
          capacity={capacity}
          cells={page.view.keys.map((key) => ({
            top: key,
            bottom: null,
            look: page.view.leaf && key === String(step?.id) ? "match" : "none",
          }))}
          font={L.table.font}
        />
      ))}

      <BigValue
        x={L.values.pages.x}
        y={L.values.pages.y}
        size={L.values.size}
        captionSize={L.values.captionSize}
        caption={copy.leaves}
        value={step?.frame.leaves ?? 0}
        sub={copy.leavesSub(Math.round((step?.frame.leafFill ?? 0) * 100))}
      />
      {[copy.splits(splits), copy.height(step?.frame.height ?? 0)].map((text, i) => (
        <Label
          key={text}
          x={L.values.notesX}
          y={L.values.notesY + i * L.values.notesDy}
          size={L.caption + 0.5}
          tone={i === 0 && splits > 0 ? "block" : "on"}
          mono
        >
          {text}
        </Label>
      ))}
    </g>
  );
}

/* ---------- Recorded runs ---------- */

function Observed({
  stage,
  layout: L,
  copy,
}: {
  readonly stage: StageParams;
  readonly layout: Layout;
  readonly copy: Copy;
}) {
  const O = L.observed;
  const rows = recordedRows();
  const select = stage.operation === "select";
  const pg = stage.db === "postgresql";
  const bars: {
    key: string;
    label: string;
    value: number;
    text: string;
    tone: Tone;
    selected: boolean;
  }[] = select
    ? observedReads(stage.db).map((bar) => ({
        key: bar.key,
        label: copy.observedQueries[bar.key as Query],
        value: bar.value,
        text: grouped(bar.value),
        tone: bar.fullScan ? "block" : "on",
        selected: bar.key === stage.query,
      }))
    : observedLeaves(stage.db).map((bar) => ({
        key: bar.key,
        label: copy.observedOrders[bar.key],
        value: bar.leaves,
        text:
          bar.density === null
            ? grouped(bar.leaves)
            : `${grouped(bar.leaves)}  ${copy.density(String(bar.density))}`,
        tone: "on",
        selected: bar.key === stage.order,
      }));
  const max = Math.max(...bars.map((bar) => bar.value));
  const scale = select
    ? (pg ? copy.observedScale.postgresql : copy.observedScale.mysql)(
        grouped(rows.reads),
        recordedPerCustomer(),
      )
    : copy.observedScale.leaves(grouped(rows.inserts));
  const items: ReactNode[] = [];
  let y = O.y + (O.stacked ? 36 : 22);
  for (const bar of bars) {
    const barY = O.stacked ? y + 15 : y;
    const w = Math.max(1.5, (bar.value / max) * O.barW);
    const fill = bar.tone === "block" ? STATE.block.strong : bar.selected ? INK : WIRE;
    items.push(
      <g key={bar.key} data-observed={bar.key} data-selected={bar.selected || undefined}>
        <Label
          x={O.labelX}
          y={y}
          size={O.size}
          anchor="start"
          tone={bar.selected ? (bar.tone === "block" ? "block" : "on") : "idle"}
          weight={bar.selected ? 700 : 400}
          mono
        >
          {bar.label}
        </Label>
        <rect x={O.barX} y={barY - 5} width={w} height={10} rx={2} fill={fill} stroke="none" />
        <Label
          x={O.barX + w + 7}
          y={barY}
          size={O.size}
          anchor="start"
          tone={bar.tone === "block" ? "block" : "on"}
          weight={bar.selected ? 700 : 400}
          mono
        >
          {bar.text}
        </Label>
      </g>,
    );
    y += O.rowH;
  }
  return (
    <g>
      <Label x={O.labelX} y={O.y} size={O.size} anchor="start" tone="on" weight={600} mono>
        {copy.observed(engineName(stage.db))}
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
