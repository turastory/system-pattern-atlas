import { COPY } from "@/entities/pattern/catalog/b-tree-index/copy";
import type { PageView, Structure } from "@/entities/pattern/catalog/b-tree-index/simulation";
import {
  cellKey,
  pageKey,
  selectState,
  THUMB,
  THUMB_PERIOD_MS,
  thumbAt,
  type CellState,
  type SelectState,
} from "@/entities/pattern/catalog/b-tree-index/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, ValueLabel } from "@/shared/sim/diagram";
import { GRID, INK, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const CAPACITY = THUMB.indexed.params.maxKeysPerPage;
const CELL_W = 3.5;
const PAGE_W = CAPACITY * CELL_W + 2;
const PAGE_H = 7;
const LEAF_PITCH = 18;
const LEVEL_Y = [6, 21, 36];
const HEAP = { x: 4, y: 74, pitch: 21, cellW: 4.5, h: 10 };
/** Most representative moment for reduced motion: the indexed query has read all 5 pages. */
const STILL_MS = THUMB.indexed.steps.length * THUMB.readMs + 400;

interface Box {
  readonly view: PageView;
  readonly x: number;
  readonly y: number;
  readonly children: readonly number[];
}

/** The index tree in thumbnail units: leaves in a row, each inner page over its children. */
function place(levels: readonly PageView[][]): Box[][] {
  const height = levels.length;
  const out: Box[][] = [];
  out[height - 1] = (levels[height - 1] ?? []).map((view, i) => ({
    view,
    x: 4 + i * LEAF_PITCH,
    y: LEVEL_Y[height - 1] ?? 36,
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
      const center = first && last ? (first.x + last.x + PAGE_W) / 2 : 4;
      return { view, x: center - PAGE_W / 2, y: LEVEL_Y[level] ?? 6, children };
    });
  }
  return out;
}

const INDEX = place(THUMB.indexed.index);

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
          x={x - 2}
          y={y - 2}
          width={w + 4}
          height={h + 4}
          rx={2.5}
          fill="none"
          stroke={INK}
          strokeWidth={0.9}
        />
      ) : null}
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={1.5}
        fill={absent ? "none" : ROLE_FILL[structure === "index" ? "queue" : "store"]}
        stroke={absent ? GRID : read ? INK : WIRE}
        strokeWidth={read ? 1.1 : 0.8}
        strokeDasharray={absent ? "2 1.5" : undefined}
      />
      {Array.from({ length: CAPACITY }, (_, i) => {
        const key = keys[i];
        if (key === undefined || absent) return null;
        const look = cellFill(state.cells[cellKey(structure, pageId, key)]);
        return (
          <rect
            key={i}
            x={x + 1 + i * cellW + 0.4}
            y={y + 1.2}
            width={cellW - 0.8}
            height={h - 2.4}
            rx={0.6}
            fill={look.fill}
            stroke={look.stroke}
            strokeWidth={0.5}
          />
        );
      })}
    </g>
  );
}

/**
 * The card loop: PostgreSQL, WHERE customer_id = 3 AND created_at >= 9 reads the root, an inner
 * page and a leaf of the index, then the 2 heap pages holding the matches; then the same query
 * without the index reads all 6 heap pages (amber) and filters out every other row.
 */
export function BTreeIndexThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMB_PERIOD_MS, STILL_MS);
  const { sel, cursor } = thumbAt(time);
  const state = selectState(sel, cursor);
  const absent = sel.params.query === "no-index";
  const read = (id: number) => (state.reads[pageKey("index", id)] ?? 0) > 0;
  const tone = sel.fullScan ? "block" : "on";

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {INDEX.slice(0, -1).flatMap((row, level) =>
            row.flatMap((parent) =>
              parent.children.map((childIndex, i) => {
                const child = INDEX[level + 1]?.[childIndex];
                if (!child) return null;
                const on = !absent && read(parent.view.id) && read(child.view.id);
                return (
                  <path
                    key={`${parent.view.id}-${child.view.id}`}
                    d={`M${parent.x + ((i + 0.5) / parent.children.length) * PAGE_W} ${parent.y + PAGE_H}L${child.x + PAGE_W / 2} ${child.y}`}
                    stroke={on ? INK : absent ? GRID : WIRE}
                    strokeWidth={on ? 1 : 0.6}
                    fill="none"
                  />
                );
              }),
            ),
          )}
          {INDEX.flat().map((box) => (
            <Page
              key={`i${box.view.id}`}
              x={box.x}
              y={box.y}
              w={PAGE_W}
              h={PAGE_H}
              cellW={CELL_W}
              keys={box.view.keys}
              structure="index"
              pageId={box.view.id}
              state={state}
              absent={absent}
            />
          ))}
          {sel.heap.map((page, i) => (
            <Page
              key={`t${page.id}`}
              x={HEAP.x + i * HEAP.pitch}
              y={HEAP.y}
              w={CAPACITY * HEAP.cellW + 2}
              h={HEAP.h}
              cellW={HEAP.cellW}
              keys={page.rows.map(String)}
              structure="table"
              pageId={page.id}
              state={state}
              absent={false}
            />
          ))}
          <Label x={154} y={68 - 26 * 0.68 - 8 * 0.75} size={8}>
            {copy.thumb.pages}
          </Label>
          <ValueLabel
            x={154}
            y={68}
            size={26}
            captionSize={8}
            value={state.indexPages + state.tablePages}
            tone={tone}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
