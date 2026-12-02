import { useMemo } from "react";

import { COPY, SQL } from "@/entities/pattern/catalog/b-tree-index/copy";
import type {
  PageView,
  SimulationParams,
  Structure,
} from "@/entities/pattern/catalog/b-tree-index/simulation";
import {
  cellKey,
  pageKey,
  selectRun,
  selectState,
  type CellState,
  type SelectRun,
  type SelectState,
} from "@/entities/pattern/catalog/b-tree-index/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, ValueLabel } from "@/shared/sim/diagram";
import { GRID, INK, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)[keyof typeof COPY];

const WIDTH = 352;
const HEIGHT = 262;
const CELL_W = 7;
const PAGE_H = 14;
const LEAF_PITCH = 32;
const INDEX_Y = [56, 84, 112];
const PRIMARY_TOP = 156;
const PRIMARY_Y = [PRIMARY_TOP, PRIMARY_TOP + 24, PRIMARY_TOP + 48];
const HEAP = { x: 8, y: 156, pitch: 42, cellW: 9, h: 20 };
const SIDE_X = 310;

/** One page read every READ_MS, then the finished run stays on screen for HOLD_MS. */
const READ_MS = 400;
const HOLD_MS = 2_200;

interface Box {
  readonly view: PageView;
  readonly x: number;
  readonly y: number;
  readonly children: readonly number[];
}

/** A tree with its leaves in a row and each inner page over its children (the thumbnail's way). */
function place(levels: readonly PageView[][], rows: readonly number[], pageW: number): Box[][] {
  const height = levels.length;
  const out: Box[][] = [];
  out[height - 1] = (levels[height - 1] ?? []).map((view, i) => ({
    view,
    x: 8 + i * LEAF_PITCH,
    y: rows[height - 1] ?? 0,
    children: [],
  }));
  for (let level = height - 2; level >= 0; level -= 1) {
    let next = 0;
    out[level] = (levels[level] ?? []).map((view) => {
      const children = view.keys.map((_, i) => next + i).concat(next + view.keys.length);
      next += view.keys.length + 1;
      const below = out[level + 1] ?? [];
      const first = below[children[0] ?? 0];
      const last = below[children.at(-1) ?? 0];
      const center = first && last ? (first.x + last.x + pageW) / 2 : 8;
      return { view, x: center - pageW / 2, y: rows[level] ?? 0, children };
    });
  }
  return out;
}

function cellFill(state: CellState | undefined): { fill: string; stroke: string } {
  if (state === "match") return { fill: INK, stroke: INK };
  if (state === "filtered") return { fill: STATE.block.soft, stroke: STATE.block.strong };
  return { fill: PAPER, stroke: WIRE };
}

function Page({
  x,
  y,
  w,
  h,
  cellW,
  capacity,
  keys,
  structure,
  pageId,
  state,
  absent,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly cellW: number;
  readonly capacity: number;
  readonly keys: readonly string[];
  readonly structure: Structure;
  readonly pageId: number;
  readonly state: SelectState;
  readonly absent: boolean;
}) {
  const read = (state.reads[pageKey(structure, pageId)] ?? 0) > 0;
  const current = state.current?.structure === structure && state.current.pageId === pageId;
  return (
    <g>
      {current ? (
        <rect
          x={x - 3}
          y={y - 3}
          width={w + 6}
          height={h + 6}
          rx={4}
          fill="none"
          stroke={INK}
          strokeWidth={1.4}
        />
      ) : null}
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={2.5}
        fill={absent ? "none" : ROLE_FILL[structure === "index" ? "queue" : "store"]}
        stroke={absent ? GRID : read ? INK : WIRE}
        strokeWidth={read ? 1.6 : 1}
        strokeDasharray={absent ? "3 2" : undefined}
      />
      {Array.from({ length: capacity }, (_, i) => {
        const key = keys[i];
        if (key === undefined || absent) return null;
        const look = cellFill(state.cells[cellKey(structure, pageId, key)]);
        return (
          <rect
            key={i}
            x={x + 1 + i * cellW + 0.7}
            y={y + 2.2}
            width={cellW - 1.4}
            height={h - 4.4}
            rx={1}
            fill={look.fill}
            stroke={look.stroke}
            strokeWidth={0.8}
          />
        );
      })}
    </g>
  );
}

function Tree({
  boxes,
  structure,
  pageW,
  capacity,
  state,
  absent,
}: {
  readonly boxes: readonly Box[][];
  readonly structure: Structure;
  readonly pageW: number;
  readonly capacity: number;
  readonly state: SelectState;
  readonly absent: boolean;
}) {
  const read = (id: number) => (state.reads[pageKey(structure, id)] ?? 0) > 0;
  return (
    <g>
      {boxes.slice(0, -1).flatMap((row, level) =>
        row.flatMap((parent) =>
          parent.children.map((childIndex, i) => {
            const child = boxes[level + 1]?.[childIndex];
            if (!child) return null;
            const on = !absent && read(parent.view.id) && read(child.view.id);
            return (
              <path
                key={`${parent.view.id}-${child.view.id}`}
                d={`M${parent.x + ((i + 0.5) / parent.children.length) * pageW} ${parent.y + PAGE_H}L${child.x + pageW / 2} ${child.y}`}
                stroke={on ? INK : absent ? GRID : WIRE}
                strokeWidth={on ? 1.6 : 0.9}
                fill="none"
              />
            );
          }),
        ),
      )}
      {boxes.flat().map((box) => (
        <Page
          key={box.view.id}
          x={box.x}
          y={box.y}
          w={pageW}
          h={PAGE_H}
          cellW={CELL_W}
          capacity={capacity}
          keys={box.view.keys}
          structure={structure}
          pageId={box.view.id}
          state={state}
          absent={absent}
        />
      ))}
    </g>
  );
}

function levelName(sel: SelectRun, structure: Structure, level: number | null, copy: Copy) {
  const height = structure === "primary" ? sel.primary.length : sel.index.length;
  if (level === 0 && height > 1) return copy.levels.root;
  if (level === height - 1) return copy.levels.leaf;
  return copy.levels.inner;
}

/** The page being read: `index root`, `heap 3`, `PRIMARY id=14 leaf`. */
export function captionAt(sel: SelectRun, cursor: number, copy: Copy): string {
  const step = sel.steps[cursor - 1];
  if (!step) return "";
  if (step.structure === "table") return copy.levels.heap(step.pageId);
  const level = levelName(sel, step.structure, step.level, copy);
  if (step.structure === "index") return `${copy.segments.index} ${level}`;
  return step.lookup === null
    ? `${copy.segments.primary} ${level}`
    : `${copy.segments.primary} ${copy.segments.lookup(step.lookup)} ${level}`;
}

/** The line once every page has been read: pages per structure. */
export function endText(sel: SelectRun, copy: Copy): string {
  const state = selectState(sel, sel.steps.length);
  const total = state.indexPages + state.tablePages;
  return `${copy.pages} ${total}: ${copy.pagesSub[sel.params.db](state.indexPages, state.tablePages)}`;
}

/** What the finished run shows beyond the page count, or null. */
export function endNote(sel: SelectRun, copy: Copy): string | null {
  switch (sel.params.query) {
    case "no-index":
      return copy.notes.noIndex;
    case "created-only":
      return copy.notes.leftmost;
    case "customer-latest":
      return copy.notes.ordered;
    case "customer-covering":
      return copy.notes.covering;
    default:
      return sel.params.db === "mysql" ? copy.notes.lookups : null;
  }
}

/**
 * One fixed query of the B-tree model, looping like the card thumbnail at about twice its size
 * and without controls: the SQL, the index tree, the heap pages (PostgreSQL) or the primary key
 * tree (InnoDB), the pages read so far, and a caption naming the page being read.
 */
export function BTreeIndexScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const sel = useMemo(() => selectRun(params), [params]);
  const capacity = params.maxKeysPerPage;
  const pageW = capacity * CELL_W + 2;
  const index = useMemo(() => place(sel.index, INDEX_Y, pageW), [sel, pageW]);
  const primary = useMemo(() => place(sel.primary, PRIMARY_Y, pageW), [sel, pageW]);
  const count = sel.steps.length;
  const period = READ_MS * count + HOLD_MS;
  const time = useLoopTime(period, period - 1);
  const ended = time >= READ_MS * count;
  const cursor = ended ? count : Math.floor(time / READ_MS) + 1;
  const state = selectState(sel, cursor);
  const absent = params.query === "no-index";
  const mysql = params.db === "mysql";
  const tone = sel.fullScan ? "block" : "on";
  const note = ended ? endNote(sel, copy) : null;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {SQL[params.query].map((line, i) => (
        <Label key={line} x={8} y={12 + i * 14} anchor="start" size={9.5} mono>
          {line}
        </Label>
      ))}

      <Label x={WIDTH - 8} y={INDEX_Y[0] ?? 0} anchor="end" size={10}>
        {absent ? copy.noIndex : copy.segments.index}
      </Label>
      <Tree
        boxes={index}
        structure="index"
        pageW={pageW}
        capacity={capacity}
        state={state}
        absent={absent}
      />

      <Label x={8} y={(mysql ? PRIMARY_TOP : HEAP.y) - 10} anchor="start" size={10} mono>
        {mysql ? copy.primaryInsert : copy.heap}
      </Label>
      {mysql ? (
        <Tree
          boxes={primary}
          structure="primary"
          pageW={pageW}
          capacity={capacity}
          state={state}
          absent={false}
        />
      ) : (
        sel.heap.map((page, i) => (
          <Page
            key={page.id}
            x={HEAP.x + i * HEAP.pitch}
            y={HEAP.y}
            w={capacity * HEAP.cellW + 2}
            h={HEAP.h}
            cellW={HEAP.cellW}
            capacity={capacity}
            keys={page.rows.map(String)}
            structure="table"
            pageId={page.id}
            state={state}
            absent={false}
          />
        ))
      )}

      <Label x={SIDE_X} y={146} size={10}>
        {copy.pages}
      </Label>
      <ValueLabel
        x={SIDE_X}
        y={176}
        size={32}
        value={state.indexPages + state.tablePages}
        tone={tone}
      />
      <Label x={SIDE_X} y={206} size={10}>
        {`${copy.rows} ${state.examined}`}
      </Label>
      <Label x={SIDE_X} y={221} size={10}>
        {copy.rowsSub(state.returned)}
      </Label>

      {ended ? (
        <Label x={WIDTH / 2} y={238} size={11.5} weight={700} tone={tone}>
          {endText(sel, copy)}
        </Label>
      ) : (
        <Label x={WIDTH / 2} y={238} size={11} tone="on">
          {captionAt(sel, cursor, copy)}
        </Label>
      )}
      {note ? (
        <Label x={WIDTH / 2} y={254} size={10.5} tone={tone}>
          {note}
        </Label>
      ) : null}
    </Diagram>
  );
}
