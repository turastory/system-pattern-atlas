import { COPY } from "@/entities/pattern/catalog/deadline-propagation/copy";
import {
  replayThumbnail,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/deadline-propagation/simulation";
import { hopView, packets } from "@/entities/pattern/catalog/deadline-propagation/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { ClockGlyph } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const XS = [17, 61, 105, 149] as const;
const NODE_W = 26;
const NODE_H = 22;
const QUEUE_CELLS = 10;
const QUEUE_W = 56;
const ROWS = [
  { propagate: false, y: 28 },
  { propagate: true, y: 76 },
] as const;

const lane = (hop: number, y: number): Point[] => [
  [XS[hop]! + NODE_W / 2 + 1, y],
  [XS[hop + 1]! - NODE_W / 2 - 2, y],
];

/**
 * The card loop: the same model, stage helpers and copy as the detail simulation, replaying the
 * thumbnail scenario twice (top without propagation, bottom with it) while C is 10x slower from
 * 2 s to 5 s. Without propagation C's workers turn red with requests the client gave up on; with
 * it they stay grey and the queue clears.
 */
export function DeadlinePropagationThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROWS.map(({ propagate, y }) => {
            const sim = replayThumbnail(propagate, time);
            const slow = THUMBNAIL_SCENARIO.faultAt(sim.now).slowFactor > 1;
            const c = hopView(sim, 2);
            return (
              <g key={String(propagate)}>
                {[0, 1, 2].map((hop) => (
                  <Lane key={hop} points={lane(hop, y)} tone="on" weight={1} arrow={false} />
                ))}
                {packets(sim)
                  .filter((packet) => !packet.back)
                  .map((packet) => (
                    <Packet
                      key={packet.key}
                      points={lane(packet.lane, y)}
                      t={packet.t}
                      tone={packet.stale ? "fail" : "on"}
                      r={1.7}
                    />
                  ))}
                <Node
                  x={XS[0]}
                  y={y}
                  w={NODE_W}
                  h={NODE_H}
                  radius={5}
                  role="client"
                  glyph="client"
                  glyphScale={0.55}
                />
                {[1, 2, 3].map((index) => (
                  <Node
                    key={index}
                    x={XS[index]!}
                    y={y}
                    w={NODE_W}
                    h={NODE_H}
                    radius={5}
                    role="service"
                    {...(propagate ? {} : { glyph: "service" as const })}
                    glyphScale={0.55}
                    tone={index === 3 && slow ? "fail" : undefined}
                  >
                    {propagate ? <ClockGlyph x={XS[index]!} y={y - 1} scale={0.5} /> : null}
                  </Node>
                ))}
                <Cells
                  x={XS[3] - 13}
                  y={y + NODE_H / 2 + 4}
                  w={26}
                  h={5}
                  slots={sim.params.hops[2].workers}
                  tones={c.workers}
                  gap={1.5}
                />
                {/* C's queue, head next to the workers */}
                <Cells
                  x={XS[3] - 13 - 4 - QUEUE_W}
                  y={y + NODE_H / 2 + 4}
                  w={QUEUE_W}
                  h={5}
                  slots={QUEUE_CELLS}
                  tones={Array.from({ length: QUEUE_CELLS }, (_, index) => {
                    const fromHead = QUEUE_CELLS - 1 - index;
                    if (fromHead >= c.queued) return "idle";
                    return fromHead < c.queuedStale ? "fail" : "on";
                  })}
                  gap={1.5}
                />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
