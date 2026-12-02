import { useMemo } from "react";

import { COPY, type StageCopy } from "@/entities/pattern/catalog/duplicate-processing/copy";
import {
  CONSUMERS,
  ORDERS,
  runScenario,
  stateAt,
  type ConsumerId,
  type SimulationParams,
  type StageState,
  type Trace,
  type TraceEvent,
} from "@/entities/pattern/catalog/duplicate-processing/simulation";
import {
  chargesOf,
  flightsAt,
  orderTone,
  takeoverLeft,
  wireTone,
} from "@/entities/pattern/catalog/duplicate-processing/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip } from "@/shared/sim/logstrip";
import type { Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 244;

/** One row of the card thumbnail at about twice the size, with the orders strip under it. */
const KAFKA = { x: 40, y: 76, w: 52, h: 44 } as const;
const PAYMENT = { x: 300, y: 76, w: 64, h: 44 } as const;
const CONSUMER_X = 170;
const CONSUMER_Y: Record<ConsumerId, number> = { c1: 48, c2: 104 };
const CONSUMER = { w: 52, h: 28 } as const;
const STRIP = { x: 40, y: 166, w: 272, h: 20 } as const;

const pollWire = (id: ConsumerId): Point[] => [
  [KAFKA.x + KAFKA.w / 2, KAFKA.y],
  [CONSUMER_X - CONSUMER.w / 2, CONSUMER_Y[id]],
];
const chargeWire = (id: ConsumerId): Point[] => [
  [CONSUMER_X + CONSUMER.w / 2, CONSUMER_Y[id]],
  [PAYMENT.x - PAYMENT.w / 2, PAYMENT.y],
];

/** Where a run that never drains stops; enough for o-1 to be charged three times. */
export const OVERRUN_WINDOW_MS = 8_000;
/** Longer runs play faster so every loop lasts about this long before the hold. */
const PLAY_MS = 7_000;
const HOLD_MS = 1_600;

/** The model time the scene shows up to. */
export function sceneEnd(trace: Trace): number {
  return trace.drained ? (trace.events.at(-1)?.at ?? 0) : OVERRUN_WINDOW_MS;
}

function eventCaption(event: TraceEvent, copy: StageCopy): string {
  const story = copy.story;
  const index = ORDERS.indexOf(event.order ?? "");
  switch (event.kind) {
    case "poll": {
      const owner = event.state.consumers.find((view) => view.id === event.consumer);
      return story.poll(event.consumer, owner?.batch.length ?? 0);
    }
    case "charged":
      return story.charged(
        event.consumer,
        event.order ?? "",
        (event.state.timesCharged[index] ?? 0) > 1,
      );
    case "replayed":
      return story.replayed(event.order ?? "");
    case "left-group":
      return story.left(event.consumer);
    case "crash":
      return story.crash;
    case "assigned":
      return story.assigned(event.consumer, event.state.committedOffset);
    case "commit":
      return story.commit(event.consumer, event.state.committedOffset);
    case "commit-failed":
      return story.commitFailed(event.consumer);
  }
}

function endLabel(trace: Trace, state: StageState, copy: StageCopy): { text: string; tone: Tone } {
  const duplicates = state.counters.duplicateCharges;
  if (duplicates > 0) {
    return {
      text:
        state.counters.commits === 0
          ? copy.story.noCommit(duplicates)
          : copy.status.duplicated(duplicates),
      tone: "fail",
    };
  }
  if (state.counters.replayed > 0) {
    return { text: copy.story.replayedEnd(state.counters.replayed), tone: "block" };
  }
  return trace.drained
    ? { text: copy.status.once, tone: "on" }
    : { text: copy.status.stuck, tone: "fail" };
}

/**
 * One fixed run of the billing group, looping like the card thumbnail: no controls. Runs longer
 * than PLAY_MS play faster, and the clock in the corner shows the model's time. The caption
 * names the latest event; the strip counts how often money moved for each order.
 */
export function DuplicateProcessingScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const { trace, charges, endMs, speed } = useMemo(() => {
    const run = runScenario(params);
    const end = sceneEnd(run);
    return { trace: run, charges: chargesOf(run), endMs: end, speed: Math.max(1, end / PLAY_MS) };
  }, [params]);
  const playMs = endMs / speed;
  const real = useLoopTime(playMs + HOLD_MS, playMs);
  const time = Math.min(endMs, real * speed);
  const { state, index } = stateAt(trace, time);
  const flights = flightsAt(trace, charges, time);
  const takeover = takeoverLeft(trace, time);
  const ended = real >= playMs;
  const latest = trace.events[index];
  const end = ended ? endLabel(trace, state, copy) : null;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {CONSUMERS.map((id) => (
        <g key={id}>
          <Lane
            points={pollWire(id)}
            tone={wireTone(flights, id, "poll")}
            weight={1.4}
            arrow={false}
          />
          <Lane
            points={chargeWire(id)}
            tone={wireTone(flights, id, "charge")}
            weight={1.4}
            arrow={false}
          />
        </g>
      ))}

      <Label x={KAFKA.x} y={KAFKA.y - KAFKA.h / 2 - 8} size={11} weight={600}>
        {copy.kafka}
      </Label>
      <Node
        x={KAFKA.x}
        y={KAFKA.y}
        w={KAFKA.w}
        h={KAFKA.h}
        radius={8}
        role="queue"
        glyph="queue"
        glyphScale={0.9}
      />
      <Label x={PAYMENT.x} y={PAYMENT.y - PAYMENT.h / 2 - 8} size={11} weight={600}>
        {copy.payment}
      </Label>
      <Node
        x={PAYMENT.x}
        y={PAYMENT.y}
        w={PAYMENT.w}
        h={PAYMENT.h}
        radius={8}
        role="service"
        glyph="service"
        glyphScale={0.9}
        {...(state.counters.duplicateCharges > 0 ? { tone: "fail" as const } : {})}
      />

      {state.consumers.map((view) => {
        const y = CONSUMER_Y[view.id];
        const tone: Tone | undefined =
          view.role === "left" ? "block" : view.role === "crashed" ? "fail" : undefined;
        const roleY = view.id === "c1" ? y - CONSUMER.h / 2 - 16 : y + CONSUMER.h / 2 + 14;
        return (
          <g key={view.id}>
            <Node
              x={CONSUMER_X}
              y={y}
              w={CONSUMER.w}
              h={CONSUMER.h}
              radius={6}
              role="worker"
              label={view.id}
              fontSize={12}
              {...(tone ? { tone } : {})}
              {...(view.id === "c1" && takeover !== null ? { countdown: takeover } : {})}
            />
            <Label x={CONSUMER_X} y={roleY} size={10.5} tone={tone ?? "on"}>
              {copy.roles[view.role]}
            </Label>
          </g>
        );
      })}

      {flights.map((flight) => {
        const wire =
          flight.hop === "poll" ? pollWire(flight.consumer) : chargeWire(flight.consumer);
        return (
          <Packet
            key={flight.id}
            points={wire}
            t={flight.reverse ? 1 - flight.t : flight.t}
            tone={flight.tone}
            r={4}
            {...(flight.failed ? { mark: "x" as const } : {})}
          />
        );
      })}

      <Label x={STRIP.x - 18} y={STRIP.y - 10} anchor="start" size={11}>
        {copy.story.times}
      </Label>
      <Label x={WIDTH - 10} y={STRIP.y - 10} anchor="end" size={11}>
        {copy.committed(state.committedOffset)}
      </Label>
      <LogStrip
        x={STRIP.x}
        y={STRIP.y}
        w={STRIP.w}
        h={STRIP.h}
        slots={ORDERS.length}
        gap={4}
        textSize={10.5}
        labelSize={11}
        cells={state.timesCharged.map((times, i) => ({
          tone: orderTone(times),
          text: ORDERS[i],
        }))}
        labels={state.timesCharged.map((times) => `×${times}`)}
      />

      <Label x={WIDTH - 10} y={14} anchor="end" size={10.5} mono>
        {copy.story.clock(time)}
      </Label>

      {end ? (
        <Label x={WIDTH - 10} y={234} anchor="end" size={12} weight={700} tone={end.tone}>
          {end.text}
        </Label>
      ) : latest ? (
        <Label x={WIDTH - 10} y={234} anchor="end" size={11} tone="on">
          {eventCaption(latest, copy)}
        </Label>
      ) : null}
    </Diagram>
  );
}
