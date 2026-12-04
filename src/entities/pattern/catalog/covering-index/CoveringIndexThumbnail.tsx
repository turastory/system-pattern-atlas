import { COPY } from "@/entities/pattern/catalog/covering-index/copy";
import {
  ROWS_PER_PAGE,
  run,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/covering-index/simulation";
import { pageLefts, readAt } from "@/entities/pattern/catalog/covering-index/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, PAPER, ROLE_FILL, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const COLUMNS = [
  { trace: run("index-scan"), center: 46 },
  { trace: run("covering"), center: 130 },
] as const;
const PAGE = { w: 22, gap: 4, slot: 6 } as const;
const LEAF_TOP = 16;
const HEAP_TOP = 66;

/**
 * The card loop: the same query on an index without amount (left) and one with it (right). The
 * left run reads the index leaf, then hops to a heap page for every match; the right run stops at
 * the leaf and its heap stays dark.
 */
export function CoveringIndexThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const height = ROWS_PER_PAGE * PAGE.slot + 4;

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {COLUMNS.map((column) => {
            const { read, ended } = readAt(column.trace, time, THUMBNAIL_SCENARIO.stepMs);
            const lefts = pageLefts(3, PAGE.w, PAGE.gap, column.center);
            const lanes = [
              {
                structure: "leaf",
                pages: column.trace.leaves,
                top: LEAF_TOP,
                fill: ROLE_FILL.cache,
              },
              { structure: "heap", pages: column.trace.heap, top: HEAP_TOP, fill: ROLE_FILL.store },
            ] as const;
            return (
              <g key={column.trace.scenario}>
                {lanes.map((lane) =>
                  lane.pages.map((page, index) => {
                    const lit = !ended && read.structure === lane.structure && read.page === index;
                    return (
                      <g key={`${lane.structure}-${index}`}>
                        <rect
                          x={lefts[index]}
                          y={lane.top}
                          width={PAGE.w}
                          height={height}
                          rx={2}
                          fill={lane.fill}
                          stroke={lit ? STATE.probe.strong : INK}
                          strokeWidth={lit ? 1.5 : 0.8}
                        />
                        {page.map((row, slot) => (
                          <rect
                            key={row.id}
                            x={lefts[index]! + 3}
                            y={lane.top + 2 + slot * PAGE.slot + 0.6}
                            width={PAGE.w - 6}
                            height={PAGE.slot - 1.2}
                            rx={1}
                            fill={
                              lit && read.ids.includes(row.id)
                                ? STATE.probe.strong
                                : row.customer === "B"
                                  ? INK
                                  : PAPER
                            }
                            stroke={INK}
                            strokeWidth={0.4}
                          />
                        ))}
                      </g>
                    );
                  }),
                )}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
