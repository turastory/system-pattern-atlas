import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/clustered-index/copy";
import {
  fillPercent,
  HOLD_MS,
  ROWS_PER_PAGE,
  run,
  stepMs,
  type PageView,
  type Scenario,
} from "@/entities/pattern/catalog/clustered-index/simulation";
import { cellText, frameAt, pageLefts } from "@/entities/pattern/catalog/clustered-index/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 206;
const INDEX = { y: 40, w: 112, h: 24, gap: 24 } as const;
const PAGE = { w: 56, gap: 10, top: 90, slot: 17 } as const;
const LANE_Y = 78;
const FOOT_Y = 194;

/**
 * One fixed scenario of the model: the index pages on top, the data pages (heap or PRIMARY
 * leaves) below, the pages the current step reads outlined in blue and the rows it takes tinted.
 * The caption names the step; once the run ends the outcome replaces it.
 */
export function ClusteredScene({ scenario }: { readonly scenario: Scenario }) {
  const copy = COPY[useLocale()];
  const trace = useMemo(() => run(scenario), [scenario]);
  const step = stepMs(scenario);
  const playMs = trace.frames.length * step;
  const time = useLoopTime(playMs + HOLD_MS, playMs);
  const { frame, ended } = frameAt(trace, time, step);
  const last = trace.frames.at(-1)!;

  const indexLefts = pageLefts(frame.index.length, INDEX.w, INDEX.gap, WIDTH / 2);
  const dataLefts = pageLefts(frame.data.length, PAGE.w, PAGE.gap, WIDTH / 2);
  const pageHeight = ROWS_PER_PAGE * PAGE.slot + 6;
  const outcome =
    scenario === "insert"
      ? copy.leaves(last.data.length, fillPercent(last))
      : scenario === "cluster"
        ? copy.customerPages(trace.frames.map((f) => f.customerPages.length))
        : copy.reads(last.reads);

  const outline = (view: PageView) => (view.lit ? STATE.probe.strong : INK);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {frame.reads > 0 ? (
        <Label x={WIDTH - 8} y={12} anchor="end" size={10} mono weight={650} tone="on">
          {copy.reads(frame.reads)}
        </Label>
      ) : null}

      {frame.index.map((view, index) => (
        <g key={view.structure}>
          <rect
            x={indexLefts[index]}
            y={INDEX.y - INDEX.h / 2}
            width={INDEX.w}
            height={INDEX.h}
            rx={5}
            fill={view.lit ? STATE.probe.soft : ROLE_FILL.store}
            stroke={outline(view)}
            strokeWidth={view.lit ? 1.6 : 1.1}
          />
          <Label
            x={indexLefts[index]! + INDEX.w / 2}
            y={INDEX.y}
            size={10}
            weight={650}
            mono
            tone={view.lit ? "probe" : "on"}
          >
            {copy.structure[view.structure]}
          </Label>
        </g>
      ))}

      {scenario === "insert" || scenario === "cluster" ? (
        <Label x={8} y={INDEX.y} anchor="start" size={9.5} mono={scenario === "insert"} tone="on">
          {copy.top[scenario]}
        </Label>
      ) : null}

      <Label x={8} y={LANE_Y} anchor="start" size={9.5}>
        {copy.dataLane[trace.layout]}
      </Label>

      {frame.data.map((view, index) => {
        const left = dataLefts[index]!;
        return (
          <g key={index}>
            <rect
              x={left}
              y={PAGE.top}
              width={PAGE.w}
              height={pageHeight}
              rx={4}
              fill={ROLE_FILL.store}
              stroke={outline(view)}
              strokeWidth={view.lit ? 1.8 : 1.1}
            />
            {Array.from({ length: ROWS_PER_PAGE }, (_, slot) => {
              const row = view.rows[slot];
              const y = PAGE.top + 3 + slot * PAGE.slot;
              const marked = row ? view.marked.includes(row.id) : false;
              return (
                <g key={slot}>
                  <rect
                    x={left + 4}
                    y={y + 1}
                    width={PAGE.w - 8}
                    height={PAGE.slot - 2}
                    rx={2}
                    fill={marked ? STATE.probe.soft : PAPER}
                    stroke={marked ? STATE.probe.strong : row ? INK : WIRE}
                    strokeWidth={0.8}
                    strokeDasharray={row ? undefined : "2 2"}
                  />
                  {row ? (
                    <text
                      x={left + PAGE.w / 2}
                      y={y + PAGE.slot / 2 + 0.5}
                      fontSize={9.5}
                      fontWeight={650}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={marked ? STATE.probe.ink : INK}
                      className="font-mono tabular-nums"
                    >
                      {cellText(trace, row)}
                    </text>
                  ) : null}
                </g>
              );
            })}
            <Label x={left + PAGE.w / 2} y={PAGE.top + pageHeight + 9} size={9} mono>
              {String(view.page)}
            </Label>
          </g>
        );
      })}

      <Label
        x={WIDTH - 8}
        y={FOOT_Y}
        anchor="end"
        size={ended ? 11 : 10.5}
        weight={ended ? 700 : 400}
        tone="on"
      >
        {ended ? outcome : copy.caption(frame.caption)}
      </Label>
    </Diagram>
  );
}
