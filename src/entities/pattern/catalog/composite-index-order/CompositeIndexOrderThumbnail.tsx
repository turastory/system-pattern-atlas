import { COPY } from "@/entities/pattern/catalog/composite-index-order/copy";
import {
  ENTRIES_PER_LEAF,
  run,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/composite-index-order/simulation";
import {
  entryStates,
  leafLefts,
  stepAt,
} from "@/entities/pattern/catalog/composite-index-order/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, PAPER, ROLE_FILL, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROWS = [
  { trace: run("range-first"), top: 22 },
  { trace: run("eq-first"), top: 66 },
] as const;
const LEAF = { w: 26, gap: 3, cell: 5, height: 24 } as const;

/**
 * The card loop: the same query on (customer_id, created_at, status) above and on
 * (customer_id, status, created_at) below. Each strip is six leaves of four entries; the upper
 * run reads four entries and drops two, the lower run reads only the two it keeps.
 */
export function CompositeIndexOrderThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROWS.map(({ trace, top }) => {
            const { step, index, ended } = stepAt(trace, time, THUMBNAIL_SCENARIO.stepMs);
            const states = entryStates(trace, ended ? trace.steps.length : index + 1);
            const active = !ended && step.kind !== "sort" ? step.entry : -1;
            const lefts = leafLefts(trace.entries.length / ENTRIES_PER_LEAF, LEAF.w, LEAF.gap, 88);
            return (
              <g key={trace.scenario}>
                {lefts.map((left, leaf) => (
                  <rect
                    key={leaf}
                    x={left}
                    y={top}
                    width={LEAF.w}
                    height={LEAF.height}
                    rx={2}
                    fill={ROLE_FILL.cache}
                    stroke={INK}
                    strokeWidth={0.8}
                  />
                ))}
                {trace.entries.map((_, position) => {
                  const left = lefts[Math.floor(position / ENTRIES_PER_LEAF)]!;
                  const state = states[position];
                  const isActive = position === active;
                  return (
                    <rect
                      key={position}
                      x={left + 2 + (position % ENTRIES_PER_LEAF) * (LEAF.cell + 1)}
                      y={top + 4}
                      width={LEAF.cell}
                      height={LEAF.height - 8}
                      rx={1}
                      fill={
                        state === "kept"
                          ? STATE.probe.strong
                          : state === "dropped"
                            ? STATE.block.soft
                            : PAPER
                      }
                      stroke={
                        isActive
                          ? STATE.probe.strong
                          : state === "dropped"
                            ? STATE.block.strong
                            : WIRE
                      }
                      strokeWidth={isActive ? 1.2 : 0.5}
                    />
                  );
                })}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
