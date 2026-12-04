import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/covering-index/copy";
import {
  HOLD_MS,
  ROWS_PER_PAGE,
  run,
  STEP_MS,
  type Row,
  type Scenario,
} from "@/entities/pattern/catalog/covering-index/simulation";
import { pageLefts, readAt } from "@/entities/pattern/catalog/covering-index/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 266;
const ROOT = { cx: 296, y: 34, w: 64, h: 20 } as const;
const PAGE = { w: 56, gap: 10, slot: 17 } as const;
const LEAF_TOP = 52;
const HEAP_LANE_Y = 150;
const HEAP_TOP = 162;
const FOOT_Y = 258;

/**
 * One fixed query: the index root, its three leaves and the three heap pages with their
 * visibility map bit. The page the current step reads is outlined in blue and the rows it takes
 * are tinted; once the run ends the outcome (page reads, Heap Fetches) replaces the caption.
 */
export function CoveringScene({ scenario }: { readonly scenario: Scenario }) {
  const copy = COPY[useLocale()];
  const trace = useMemo(() => run(scenario), [scenario]);
  const playMs = trace.reads.length * STEP_MS;
  const time = useLoopTime(playMs + HOLD_MS, playMs);
  const { read, ended } = readAt(trace, time, STEP_MS);
  const lefts = pageLefts(3, PAGE.w, PAGE.gap, WIDTH / 2);
  const pageHeight = ROWS_PER_PAGE * PAGE.slot + 6;
  const lit = (structure: string, page: number) =>
    !ended && read.structure === structure && read.page === page;

  const pages = (rows: readonly (readonly Row[])[], structure: "leaf" | "heap", top: number) =>
    rows.map((page, index) => {
      const left = lefts[index]!;
      const isLit = lit(structure, index);
      return (
        <g key={`${structure}-${index}`}>
          <rect
            x={left}
            y={top}
            width={PAGE.w}
            height={pageHeight}
            rx={4}
            fill={structure === "leaf" ? ROLE_FILL.cache : ROLE_FILL.store}
            stroke={isLit ? STATE.probe.strong : INK}
            strokeWidth={isLit ? 1.8 : 1.1}
          />
          {page.map((row, slot) => {
            const marked = isLit && read.ids.includes(row.id);
            const y = top + 3 + slot * PAGE.slot;
            return (
              <g key={row.id}>
                <rect
                  x={left + 4}
                  y={y + 1}
                  width={PAGE.w - 8}
                  height={PAGE.slot - 2}
                  rx={2}
                  fill={marked ? STATE.probe.soft : PAPER}
                  stroke={marked ? STATE.probe.strong : INK}
                  strokeWidth={0.8}
                />
                <text
                  x={left + PAGE.w / 2}
                  y={y + PAGE.slot / 2 + 0.5}
                  fontSize={9}
                  fontWeight={650}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={marked ? STATE.probe.ink : INK}
                  className="font-mono tabular-nums"
                >
                  {`${row.customer}${row.id}`}
                </text>
              </g>
            );
          })}
          <Label x={left + PAGE.w / 2} y={top + pageHeight + 8} size={8.5} mono>
            {String(index)}
          </Label>
        </g>
      );
    });

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={9} mono tone="on">
        {copy.query[scenario]}
      </Label>
      <Label x={8} y={ROOT.y} anchor="start" size={9.5} mono weight={650} tone="on">
        {copy.index(trace.hasPayload)}
      </Label>
      <rect
        x={ROOT.cx - ROOT.w / 2}
        y={ROOT.y - ROOT.h / 2}
        width={ROOT.w}
        height={ROOT.h}
        rx={4}
        fill={lit("root", 0) ? STATE.probe.soft : ROLE_FILL.cache}
        stroke={lit("root", 0) ? STATE.probe.strong : INK}
        strokeWidth={lit("root", 0) ? 1.6 : 1.1}
      />
      <Label x={ROOT.cx} y={ROOT.y} size={9.5} weight={650} tone={lit("root", 0) ? "probe" : "on"}>
        {copy.root}
      </Label>

      {pages(trace.leaves, "leaf", LEAF_TOP)}

      <Label x={8} y={HEAP_LANE_Y} anchor="start" size={9.5}>
        {copy.heap}
      </Label>
      {trace.allVisible.map((visible, index) => {
        const x = lefts[index]! + PAGE.w / 2;
        return (
          <g key={index}>
            <rect
              x={x - 14}
              y={HEAP_LANE_Y - 6.5}
              width={28}
              height={13}
              rx={2}
              fill={visible ? INK : PAPER}
              stroke={visible ? INK : WIRE}
              strokeWidth={0.8}
              strokeDasharray={visible ? undefined : "2 2"}
            />
            <text
              x={x}
              y={HEAP_LANE_Y + 0.5}
              fontSize={7.5}
              fontWeight={650}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={visible ? PAPER : WIRE}
            >
              {copy.vm}
            </text>
          </g>
        );
      })}
      {pages(trace.heap, "heap", HEAP_TOP)}

      <Label
        x={WIDTH - 8}
        y={FOOT_Y}
        anchor="end"
        size={ended ? 11 : 10.5}
        weight={ended ? 700 : 400}
        tone={ended && trace.heapFetches > 0 ? "block" : "on"}
      >
        {ended
          ? copy.outcome(trace.reads.length, trace.indexOnly ? trace.heapFetches : null)
          : copy.caption(read, trace.indexOnly)}
      </Label>
    </Diagram>
  );
}
