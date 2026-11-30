import { COPY } from "@/entities/pattern/catalog/transactional-outbox/copy";
import {
  runScenario,
  stateAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/transactional-outbox/simulation";
import {
  ACTOR_GLYPH,
  ACTOR_ROLE,
  ACTORS,
  hopTones,
  packetsFor,
  restartLeft,
  topicCells,
  type Hop,
} from "@/entities/pattern/catalog/transactional-outbox/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Lane, Node, Packet } from "@/shared/sim/diagram";
import { curve, type Point } from "@/shared/sim/geometry";
import type { Actor } from "@/entities/pattern/catalog/transactional-outbox/simulation";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card computes its trace once. */
const TRACE = runScenario(THUMBNAIL_SCENARIO.params);

/** The detail stage's wide layout, scaled down: service and broker on top, DB and relay below. */
const NODES: Record<Actor, Point> = {
  service: [22, 40],
  broker: [104, 40],
  consumer: [152, 40],
  db: [22, 88],
  relay: [70, 88],
};
const W = 32;
const H = 24;
const LANES: Record<Hop, readonly Point[]> = {
  write: [
    [22, 53],
    [22, 75],
  ],
  direct: [
    [39, 40],
    [87, 40],
  ],
  read: [
    [39, 85],
    [53, 85],
  ],
  mark: [
    [53, 92],
    [39, 92],
  ],
  publish: curve([87, 88], [100, 88], [100, 70], [100, 53], 10),
  consume: [
    [121, 40],
    [135, 40],
  ],
};

/**
 * The card loop: the same model and stage helpers as the detail simulation. The polling relay
 * dies between publishing and marking the row sent, publishes again after restarting, and the
 * topic ends up with a second copy (amber).
 */
export function TransactionalOutboxThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const { state } = stateAt(TRACE, time);
  const packets = packetsFor(TRACE, time);
  const tones = hopTones(packets);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {(Object.keys(LANES) as Hop[]).map((hop) => (
            <g key={hop} opacity={hop === "direct" ? 0.25 : 1}>
              <Lane points={LANES[hop]} tone={tones[hop] ?? "idle"} weight={1} />
            </g>
          ))}
          {ACTORS.map((actor) => {
            const [x, y] = NODES[actor];
            const left = restartLeft(TRACE, state, actor, time);
            return (
              <Node
                key={actor}
                x={x}
                y={y}
                w={W}
                h={H}
                radius={6}
                role={ACTOR_ROLE[actor]}
                glyph={ACTOR_GLYPH[actor]}
                glyphScale={0.6}
                tone={state.down.includes(actor) ? "fail" : undefined}
                {...(left === null ? {} : { countdown: left })}
              />
            );
          })}
          {packets.map((packet) => (
            <Packet
              key={packet.id}
              points={LANES[packet.hop]}
              t={packet.t}
              tone={packet.tone}
              r={2.6}
            />
          ))}
          <Cells x={88} y={14} w={32} h={8} slots={3} gap={2} tones={topicCells(state)} />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
