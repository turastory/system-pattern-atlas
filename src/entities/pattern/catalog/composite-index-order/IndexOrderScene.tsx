import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/composite-index-order/copy";
import {
  ENTRIES_PER_LEAF,
  HOLD_MS,
  run,
  stepMsOf,
  type Scenario,
} from "@/entities/pattern/catalog/composite-index-order/simulation";
import {
  entryStates,
  failedColumn,
  keyOf,
  leafLefts,
  stepAt,
} from "@/entities/pattern/catalog/composite-index-order/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 222;
const ROOT = { cx: 312, y: 46, w: 56, h: 20 } as const;
const LEAF = { w: 52, gap: 5, slot: 17 } as const;
const LEAF_TOP = 72;
const COUNTERS_Y = 172;
const FOOT_Y = 206;

/**
 * One fixed query on one index: the root and six leaves of four entries in index order. A seek
 * draws a line from the root to the top of the leaf it lands in and outlines the entry; each read outlines the entry, which stays
 * filled when it matches and dashed when a condition filters it out. Once the run ends the outcome
 * (seeks, entries read, rows, sort) replaces the caption.
 */
export function IndexOrderScene({ scenario }: { readonly scenario: Scenario }) {
  const copy = COPY[useLocale()];
  const trace = useMemo(() => run(scenario), [scenario]);
  const stepMs = stepMsOf(trace);
  const playMs = trace.steps.length * stepMs;
  const time = useLoopTime(playMs + HOLD_MS, playMs);
  const { step, index, ended } = stepAt(trace, time, stepMs);
  const done = ended ? trace.steps.length : index + 1;
  const states = entryStates(trace, done);
  const lefts = leafLefts(trace.entries.length / ENTRIES_PER_LEAF, LEAF.w, LEAF.gap, WIDTH / 2);
  const leafHeight = ENTRIES_PER_LEAF * LEAF.slot + 6;
  const slotOf = (position: number) => ({
    x: lefts[Math.floor(position / ENTRIES_PER_LEAF)]! + 4,
    y: LEAF_TOP + 3 + (position % ENTRIES_PER_LEAF) * LEAF.slot,
  });
  const active = !ended && step.kind !== "sort" ? step.entry : -1;
  const seeking = !ended && step.kind === "seek";
  const counted = trace.steps.slice(0, done);
  const seeks = counted.filter((item) => item.kind === "seek").length;
  const reads = counted.filter((item) => item.kind === "read");
  const matches = reads.filter((item) => item.kind === "read" && item.isMatch).length;

  const caption = () => {
    if (step.kind === "sort") return copy.caption.sort(step.rows);
    const row = trace.entries[step.entry]!;
    const key = keyOf(trace.index, row);
    if (step.kind === "seek") return copy.caption.seek(key);
    return step.isMatch
      ? copy.caption.kept(key)
      : copy.caption.dropped(key, failedColumn(scenario, row) ?? "");
  };

  const order = copy.order[scenario];
  const target = seeking ? slotOf(step.entry) : null;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={8.5} mono tone="on">
        {copy.where[scenario]}
      </Label>
      {order ? (
        <Label x={8} y={25} anchor="start" size={8.5} mono tone="on">
          {order}
        </Label>
      ) : null}
      <Label x={8} y={ROOT.y} anchor="start" size={9} mono weight={650} tone="on">
        {copy.index(trace.index)}
      </Label>
      <rect
        x={ROOT.cx - ROOT.w / 2}
        y={ROOT.y - ROOT.h / 2}
        width={ROOT.w}
        height={ROOT.h}
        rx={4}
        fill={seeking ? STATE.probe.soft : ROLE_FILL.cache}
        stroke={seeking ? STATE.probe.strong : INK}
        strokeWidth={seeking ? 1.6 : 1.1}
      />
      <Label x={ROOT.cx} y={ROOT.y} size={9.5} weight={650} tone={seeking ? "probe" : "on"}>
        {copy.root}
      </Label>
      {target ? (
        <line
          x1={ROOT.cx}
          y1={ROOT.y + ROOT.h / 2}
          x2={target.x + (LEAF.w - 8) / 2}
          y2={LEAF_TOP - 1}
          stroke={STATE.probe.strong}
          strokeWidth={1.4}
          strokeDasharray="3 2"
        />
      ) : null}

      {lefts.map((left, leaf) => (
        <rect
          key={`leaf-${leaf}`}
          x={left}
          y={LEAF_TOP}
          width={LEAF.w}
          height={leafHeight}
          rx={4}
          fill={ROLE_FILL.cache}
          stroke={INK}
          strokeWidth={1.1}
        />
      ))}
      {trace.entries.map((row, position) => {
        const { x, y } = slotOf(position);
        const state = states[position];
        const isActive = position === active;
        const fill =
          state === "kept" ? STATE.probe.soft : state === "dropped" ? STATE.block.soft : PAPER;
        const stroke = isActive
          ? STATE.probe.strong
          : state === "kept"
            ? STATE.probe.strong
            : state === "dropped"
              ? STATE.block.strong
              : WIRE;
        return (
          <g key={keyOf(trace.index, row)}>
            <rect
              x={x}
              y={y + 1}
              width={LEAF.w - 8}
              height={LEAF.slot - 2}
              rx={2}
              fill={fill}
              stroke={stroke}
              strokeWidth={isActive ? 1.8 : 0.8}
              strokeDasharray={state === "dropped" ? "2 1.5" : undefined}
            />
            <text
              x={x + (LEAF.w - 8) / 2}
              y={y + LEAF.slot / 2 + 0.5}
              fontSize={8.5}
              fontWeight={650}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={
                state === "kept" ? STATE.probe.ink : state === "dropped" ? STATE.block.ink : INK
              }
              className="font-mono tabular-nums"
            >
              {keyOf(trace.index, row)}
            </text>
          </g>
        );
      })}

      <Label x={8} y={COUNTERS_Y} anchor="start" size={9.5} mono tone="on">
        {copy.counters(seeks, reads.length, matches)}
      </Label>

      <Label
        x={WIDTH - 8}
        y={FOOT_Y}
        anchor="end"
        size={ended ? 11 : 10.5}
        weight={ended ? 700 : 400}
        tone={ended && (trace.reads > trace.matches || trace.isSorted) ? "block" : "on"}
      >
        {ended ? copy.outcome(trace.seeks, trace.reads, trace.matches, trace.isSorted) : caption()}
      </Label>
    </Diagram>
  );
}
