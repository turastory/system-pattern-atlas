import { COPY } from "@/entities/pattern/catalog/clustered-index/copy";
import {
  ROWS_PER_PAGE,
  run,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/clustered-index/simulation";
import { frameAt, pageLefts } from "@/entities/pattern/catalog/clustered-index/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROWS = [
  { trace: run("heap-range"), top: 14 },
  { trace: run("clustered-range"), top: 64 },
] as const;
const PAGE = { w: 30, gap: 8, slot: 7.5 } as const;
const INDEX = { x: 10, w: 26, h: 12 } as const;

/**
 * The card loop: the same twelve rows in a heap (top) and in clustered PRIMARY leaves (bottom).
 * One id range reads its pages a step at a time: the heap lights three scattered pages, the
 * clustered index one leaf. The rows the range takes are filled blue.
 */
export function ClusteredIndexThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const height = ROWS_PER_PAGE * PAGE.slot + 4;

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROWS.map((row) => {
            const { frame, index } = frameAt(row.trace, time, THUMBNAIL_SCENARIO.stepMs);
            const lefts = pageLefts(frame.data.length, PAGE.w, PAGE.gap, 110);
            const taken = new Set(
              row.trace.frames
                .slice(0, index + 1)
                .flatMap((f) => f.data.flatMap((view) => view.marked)),
            );
            const indexLit = frame.index.some((view) => view.lit);
            return (
              <g key={row.trace.scenario}>
                <rect
                  x={INDEX.x}
                  y={row.top + height / 2 - INDEX.h / 2}
                  width={INDEX.w}
                  height={INDEX.h}
                  rx={2.5}
                  fill={indexLit ? STATE.probe.soft : ROLE_FILL.store}
                  stroke={indexLit ? STATE.probe.strong : INK}
                  strokeWidth={0.9}
                />
                {frame.data.map((view, page) => (
                  <g key={page}>
                    <rect
                      x={lefts[page]}
                      y={row.top}
                      width={PAGE.w}
                      height={height}
                      rx={2.5}
                      fill={ROLE_FILL.store}
                      stroke={view.lit ? STATE.probe.strong : INK}
                      strokeWidth={view.lit ? 1.5 : 0.9}
                    />
                    {Array.from({ length: ROWS_PER_PAGE }, (_, slot) => {
                      const cell = view.rows[slot];
                      return (
                        <rect
                          key={slot}
                          x={lefts[page]! + 3}
                          y={row.top + 2 + slot * PAGE.slot + 0.7}
                          width={PAGE.w - 6}
                          height={PAGE.slot - 1.4}
                          rx={1}
                          fill={cell ? (taken.has(cell.id) ? STATE.probe.strong : INK) : PAPER}
                          stroke={cell ? "none" : WIRE}
                          strokeWidth={0.6}
                        />
                      );
                    })}
                  </g>
                ))}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
