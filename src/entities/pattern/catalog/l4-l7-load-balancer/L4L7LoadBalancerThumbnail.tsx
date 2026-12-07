import { COPY } from "@/entities/pattern/catalog/l4-l7-load-balancer/copy";
import {
  BACKENDS,
  simulate,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/l4-l7-load-balancer/simulation";
import { HOLD_MS, runEnd, tallyAt } from "@/entities/pattern/catalog/l4-l7-load-balancer/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Node } from "@/shared/sim/diagram";
import { GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUNS = [
  { key: "l4", run: simulate(THUMBNAIL_SCENARIO.l4), y: 34 },
  { key: "l7", run: simulate(THUMBNAIL_SCENARIO.l7), y: 82 },
] as const;
const END = Math.max(...RUNS.map((row) => runEnd(row.run)));
const BAR = { x: 50, gap: 40, w: 26, h: 34 } as const;

/**
 * The card loop: the same four kept connections through an L4 and an L7 balancer. Under L4 one
 * backend's bar climbs to half of all requests; under L7 the three bars grow evenly.
 */
export function L4L7LoadBalancerThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(END + HOLD_MS, END);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {RUNS.map((row) => {
            const tally = tallyAt(row.run, time);
            const total = row.run.requests.length;
            return (
              <g key={row.key}>
                <Node
                  x={22}
                  y={row.y - BAR.h / 2 + 4}
                  w={30}
                  h={22}
                  radius={5}
                  role="gate"
                  label={copy.thumb[row.key]}
                  fontSize={10}
                />
                {BACKENDS.map((backend, index) => {
                  const h = (tally.counts[backend] / total) * BAR.h * 2;
                  const x = BAR.x + index * BAR.gap;
                  const isHeavy = tally.counts[backend] / total > 0.4;
                  return (
                    <g key={backend}>
                      <rect
                        x={x}
                        y={row.y - BAR.h}
                        width={BAR.w}
                        height={BAR.h}
                        rx={2}
                        fill={GRID}
                      />
                      <rect
                        x={x}
                        y={row.y - Math.min(BAR.h, h)}
                        width={BAR.w}
                        height={Math.min(BAR.h, h)}
                        rx={2}
                        fill={toneColor(isHeavy ? "block" : "on")}
                      />
                      <Label x={x + BAR.w / 2} y={row.y + 8} size={7.5} mono>
                        {backend}
                      </Label>
                    </g>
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
