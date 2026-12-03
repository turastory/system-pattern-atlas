import { COPY } from "@/entities/pattern/catalog/shuffle-sharding/copy";
import {
  CUSTOMERS,
  replay,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/shuffle-sharding/simulation";
import { cellOf, STATE_TONE } from "@/entities/pattern/catalog/shuffle-sharding/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Node } from "@/shared/sim/diagram";
import { GRID, PAPER, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const PANEL_H = 56;
const COLUMNS = 14;
const CELL = { w: 10, h: 9, gap: 2 } as const;
const GRID_X0 = (176 - (COLUMNS * (CELL.w + CELL.gap) - CELL.gap)) / 2;

/**
 * The card loop: the thumbnail scenario from simulation.ts, both fleets replayed through the
 * same model. Top, plain sharding: the poison customer's two workers stop and its whole shard
 * of 7 customers (half a row) turns red. Bottom, shuffle sharding: the same two stops leave one
 * red customer, and the 12 that share a worker turn blue (answered after a retry).
 */
export function ShuffleShardingThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <line x1={0} x2={176} y1={PANEL_H} y2={PANEL_H} stroke={GRID} />
          {([THUMBNAIL_SCENARIO.fixed, THUMBNAIL_SCENARIO.shuffle] as const).map(
            (params, panel) => {
              const sim = replay(params, time);
              const top = panel * PANEL_H;
              return (
                <g key={params.sharding}>
                  {Array.from({ length: params.workers }, (_, worker) => (
                    <Node
                      key={worker}
                      x={32 + worker * 16}
                      y={top + 12}
                      w={12}
                      h={11}
                      radius={2.5}
                      role="worker"
                      {...(sim.isDown(worker) ? { tone: "fail" as const } : {})}
                    />
                  ))}
                  {Array.from({ length: CUSTOMERS }, (_, customer) => {
                    const { col, row } = cellOf(customer, COLUMNS);
                    const tone = STATE_TONE[sim.customerState(customer)];
                    const state = tone === "on" || tone === "idle" ? null : STATE[tone];
                    return (
                      <rect
                        key={customer}
                        x={GRID_X0 + col * (CELL.w + CELL.gap)}
                        y={top + 26 + row * (CELL.h + CELL.gap)}
                        width={CELL.w}
                        height={CELL.h}
                        rx={2}
                        fill={state ? state.soft : PAPER}
                        stroke={state ? state.strong : GRID}
                        strokeWidth={customer === params.poisonCustomer ? 1.4 : 1}
                      />
                    );
                  })}
                </g>
              );
            },
          )}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
