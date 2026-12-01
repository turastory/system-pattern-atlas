import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/noisy-neighbor/copy";
import {
  NOISY,
  PROTECTED_PARAMS,
  TENANTS,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/noisy-neighbor/simulation";
import { Replay, tenantViews } from "@/entities/pattern/catalog/noisy-neighbor/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Lane, Node, ValueLabel } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { GRID, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const PANEL_W = 88;
const TENANT_X = 9;
const ROW_TOP = 28;
const ROW_STEP = 10;
const QUEUE_X = 40;
const QUEUE_W = 28;
const SERVER_X = 80;
/** One queue cell stands for this many waiting requests. */
const PER_CELL = 5;

const tenantY = (index: number) => ROW_TOP + ROW_STEP * index;
const MID = tenantY((TENANTS.length - 1) / 2);

function queueY(index: number, count: number): number {
  if (count <= 1) return MID;
  return ROW_TOP + (ROW_STEP * (TENANTS.length - 1) * index) / (count - 1);
}

/**
 * The card loop: the thumbnail scenario from simulation.ts replayed through the same model, with
 * one shared queue (left) and the config example's queues=8, handSize=2 (right). Lanes are each
 * tenant's hand of queues. When tenant-a surges at 2 s, the shared queue fills and the other
 * tenants' slowest reply climbs; on the right only tenant-a's queues fill.
 */
export function NoisyNeighborThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const [replay] = useState(
    () =>
      new Replay([THUMBNAIL_SCENARIO.params, PROTECTED_PARAMS], THUMBNAIL_SCENARIO.trigger.atMs),
  );
  const sims = replay.at(time);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <line x1={PANEL_W} x2={PANEL_W} y1={6} y2={106} stroke={GRID} strokeWidth={1} />
          {sims.map((sim, panel) => {
            const ox = panel * PANEL_W;
            const hands = sim.hands();
            const queues = sim.queueViews();
            const views = tenantViews(sim);
            const triggered = sim.triggeredAt !== null;
            const slowest = Math.max(
              0,
              ...views.filter((view) => view.tenant !== NOISY).map((view) => view.maxLatencyMs),
            );
            const queueH = queues.length <= 1 ? 8 : 6;
            const cells = Math.ceil(sim.params.queueLengthLimit / PER_CELL);
            return (
              <g key={panel}>
                {TENANTS.map((tenant, index) =>
                  (hands[tenant] ?? []).map((queue) => {
                    const qy = queueY(queue, queues.length);
                    const points: Point[] = [
                      [ox + TENANT_X + 4, tenantY(index)],
                      [ox + TENANT_X + 9, tenantY(index)],
                      [ox + QUEUE_X - 4, qy],
                      [ox + QUEUE_X, qy],
                    ];
                    const noisy = tenant === NOISY && triggered;
                    return (
                      <Lane
                        key={`${tenant}${queue}`}
                        points={points}
                        tone={noisy ? "block" : "idle"}
                        weight={noisy ? 1.3 : 0.7}
                        arrow={false}
                      />
                    );
                  }),
                )}
                {queues.map((queue) => (
                  <Lane
                    key={queue.index}
                    points={[
                      [ox + QUEUE_X + QUEUE_W, queueY(queue.index, queues.length)],
                      [ox + SERVER_X - 6, MID],
                    ]}
                    tone={queue.waiting.length > 0 ? "on" : "idle"}
                    weight={0.7}
                    arrow={false}
                  />
                ))}
                {queues.map((queue) => {
                  const tones: Tone[] = [];
                  for (let at = 0; at < queue.waiting.length; at += PER_CELL) {
                    const group = queue.waiting.slice(at, at + PER_CELL);
                    const noisy = group.filter((wait) => wait.tenant === NOISY).length;
                    tones.push(noisy * 2 >= group.length ? "block" : "on");
                  }
                  return (
                    <Cells
                      key={queue.index}
                      x={ox + QUEUE_X}
                      y={queueY(queue.index, queues.length) - queueH / 2}
                      w={QUEUE_W}
                      h={queueH}
                      slots={cells}
                      gap={0.6}
                      tones={tones}
                    />
                  );
                })}
                {views.map((view, index) => (
                  <Node
                    key={view.tenant}
                    x={ox + TENANT_X}
                    y={tenantY(index)}
                    w={8}
                    h={7}
                    radius={2}
                    role="client"
                    {...(view.tenant === NOISY && triggered
                      ? { tone: "block" as const }
                      : view.tenant !== NOISY && view.rejectedNow
                        ? { tone: "fail" as const }
                        : {})}
                  />
                ))}
                <Node x={ox + SERVER_X} y={MID} w={12} h={24} radius={3} role="service" />
                <ValueLabel
                  x={ox + PANEL_W / 2}
                  y={12}
                  size={13}
                  value={slowest > 0 ? copy.latency(slowest) : "-"}
                  tone={slowest > 3 * sim.params.serviceMs ? "fail" : "on"}
                />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
