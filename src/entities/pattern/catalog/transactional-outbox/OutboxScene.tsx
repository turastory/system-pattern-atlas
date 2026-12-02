import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/transactional-outbox/copy";
import {
  runScenario,
  stateAt,
  type Actor,
  type SimulationParams,
} from "@/entities/pattern/catalog/transactional-outbox/simulation";
import {
  ACTOR_GLYPH,
  ACTOR_ROLE,
  ACTORS,
  activeSteps,
  hopsFor,
  hopTones,
  isOutboxMode,
  orderCell,
  OUTCOME_TONE,
  outboxCell,
  packetsFor,
  restartLeft,
  topicCells,
  type Hop,
} from "@/entities/pattern/catalog/transactional-outbox/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import { curve, type Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;
const W = 72;
const H = 46;

/** The card thumbnail's layout at twice the size: service and broker on top, DB and relay below. */
const NODES: Record<Actor, Point> = {
  service: [44, 76],
  broker: [208, 76],
  consumer: [304, 76],
  db: [44, 170],
  relay: [140, 170],
};

const LANES: Record<Hop, readonly Point[]> = {
  write: [
    [44, 99],
    [44, 147],
  ],
  direct: [
    [80, 76],
    [172, 76],
  ],
  read: [
    [80, 163],
    [104, 163],
  ],
  mark: [
    [104, 177],
    [80, 177],
  ],
  publish: curve([176, 170], [204, 170], [204, 132], [204, 99], 10),
  consume: [
    [244, 76],
    [268, 76],
  ],
};

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_200;

/**
 * One fixed run of the outbox model, looping like a card thumbnail: no controls. The caption
 * under the diagram names the step in progress, and the outcome appears once the run ends.
 */
export function OutboxScene({ params }: { readonly params: SimulationParams }) {
  const locale = useLocale();
  const copy = COPY[locale];
  const trace = useMemo(() => runScenario(params), [params]);
  const time = useLoopTime(trace.endsAt + HOLD_MS, trace.endsAt + 1);
  const { state } = stateAt(trace, time);
  const packets = packetsFor(trace, time);
  const tones = hopTones(packets);
  const used = hopsFor(params.mode);
  const outbox = isOutboxMode(params.mode);
  const order = orderCell(state);
  const row = outboxCell(state);
  const current = activeSteps(trace, time).at(-1);
  const downActor = state.down.at(-1);
  const caption = current
    ? copy.steps[current.step]
    : downActor
      ? copy.down(copy.nodes[downActor])
      : null;
  const ended = time >= trace.endsAt;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.outcomes[trace.outcome]}>
      {(Object.keys(LANES) as Hop[]).map((hop) =>
        used.includes(hop) ? (
          <Lane key={hop} points={LANES[hop]} tone={tones[hop] ?? "idle"} weight={1.4} />
        ) : null,
      )}
      {ACTORS.map((actor) => {
        if (actor === "relay" && !outbox) return null;
        const [x, y] = NODES[actor];
        const left = restartLeft(trace, state, actor, time);
        return (
          <Node
            key={actor}
            x={x}
            y={y}
            w={W}
            h={H}
            radius={8}
            role={ACTOR_ROLE[actor]}
            glyph={ACTOR_GLYPH[actor]}
            glyphScale={0.8}
            label={copy.nodes[actor]}
            fontSize={11}
            tone={state.down.includes(actor) ? "fail" : undefined}
            {...(left === null ? {} : { countdown: left })}
          />
        );
      })}
      {packets.map((packet) => (
        <Packet key={packet.id} points={LANES[packet.hop]} t={packet.t} tone={packet.tone} r={4} />
      ))}

      <Label x={172} y={22} anchor="end" size={11}>
        {copy.topic}
      </Label>
      <Cells x={178} y={16} w={60} h={12} slots={3} gap={3} tones={topicCells(state)} />

      <Label x={304} y={116} size={11}>
        {`${copy.applied} ${state.applied}`}
      </Label>

      <Label x={10} y={208} anchor="start" size={11} mono>
        orders
      </Label>
      <Cells
        x={58}
        y={202}
        w={22}
        h={12}
        slots={1}
        tones={order.tone ? [order.tone] : []}
        dashed={order.dashed}
      />
      {outbox ? (
        <>
          <Label x={10} y={226} anchor="start" size={11} mono>
            outbox
          </Label>
          <Cells
            x={58}
            y={220}
            w={22}
            h={12}
            slots={1}
            tones={row.tone ? [row.tone] : []}
            dashed={row.dashed}
          />
        </>
      ) : null}

      {ended ? (
        <Label
          x={342}
          y={226}
          anchor="end"
          size={12}
          weight={700}
          tone={OUTCOME_TONE[trace.outcome]}
        >
          {copy.outcomes[trace.outcome]}
        </Label>
      ) : caption ? (
        <Label x={342} y={226} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      ) : null}
    </Diagram>
  );
}
