import { useMemo } from "react";

import { COPY, type StageCopy } from "@/entities/pattern/catalog/dead-letter-queue/copy";
import {
  BAD_MESSAGE,
  CONFIG_NAMES,
  MESSAGES,
  runScenario,
  STEP_MS,
  stateAt,
  type SimulationParams,
  type Trace,
} from "@/entities/pattern/catalog/dead-letter-queue/simulation";
import {
  flightsAt,
  hopTones,
  nextWait,
  OUTCOME_TONE,
  processedCells,
  queueCells,
  redrivenBodies,
  type Hop,
} from "@/entities/pattern/catalog/dead-letter-queue/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip } from "@/shared/sim/logstrip";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 240;
const W = 76;
const H = 44;
const QUEUE: Point = [56, 56];
const CONSUMER: Point = [184, 56];
const DLQ: Point = [56, 172];

/** The card thumbnail's layout at about twice the size, with the DLQ under the source queue. */
const LANES: Record<Hop, readonly Point[]> = {
  receive: [
    [94, 48],
    [146, 48],
  ],
  delete: [
    [146, 64],
    [94, 64],
  ],
  move: [
    [48, 82],
    [48, 150],
  ],
  redrive: [
    [64, 150],
    [64, 82],
  ],
};

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/** The step in progress, for the caption: each step runs during the STEP_MS before its event. */
function captionAt(trace: Trace, time: number, copy: StageCopy): string | null {
  const event = trace.events.find((item) => time >= item.at - STEP_MS && time < item.at);
  if (!event) return null;
  const body = event.body ?? "";
  switch (event.kind) {
    case "processed":
      return `${body} ${copy.legend.processed}`;
    case "failed":
      return `${body} ${copy.legend.failed}`;
    case "moved":
      return `${body} ${copy.steps.move}`;
    case "move-task":
      return copy.steps.redrive;
    case "fix":
      return copy.fix;
    case "empty":
      return event.state.source.length > 0 ? copy.legend.blocked : copy.legend.empty;
  }
}

/**
 * One fixed run of the dead-letter queue model, looping like a card thumbnail: no controls. The
 * source queue's messages sit under it, the processed order on the right, and the DLQ (when the
 * queue has a redrive policy) under the source queue with its depth alarm.
 */
export function DeadLetterQueueScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const { trace, redriven } = useMemo(() => {
    const run = runScenario(params);
    return { trace: run, redriven: redrivenBodies(run) };
  }, [params]);
  const time = useLoopTime(trace.endsAt + HOLD_MS, trace.endsAt + 1);
  const ended = time >= trace.endsAt;
  const { state } = stateAt(trace, time);
  const flights = flightsAt(trace, time);
  const tones = hopTones(flights);
  const failing = flights.some((flight) => flight.failed && flight.t > 0.85);
  const step = Math.min(Math.ceil(time / STEP_MS), trace.endsAt / STEP_MS);
  const bad = state.source.find((message) => message.body === BAD_MESSAGE);
  const wait = nextWait(trace, time);
  const caption = captionAt(trace, time, copy);
  const hops: readonly Hop[] = params.redrivePolicy
    ? params.moveTask
      ? ["receive", "delete", "move", "redrive"]
      : ["receive", "delete", "move"]
    : ["receive", "delete"];

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.outcomes[trace.outcome]}>
      <Label x={342} y={16} anchor="end" size={10} mono>
        {copy.stepN(step)}
      </Label>
      {hops.map((hop) => (
        <Lane key={hop} points={LANES[hop]} tone={tones[hop] ?? "idle"} weight={1.4} />
      ))}
      <Node
        x={QUEUE[0]}
        y={QUEUE[1]}
        w={W}
        h={H}
        radius={8}
        role="queue"
        glyph="queue"
        glyphScale={0.8}
        label={copy.queueTitle}
        fontSize={11}
      />
      <Node
        x={CONSUMER[0]}
        y={CONSUMER[1]}
        w={W}
        h={H}
        radius={8}
        role="worker"
        glyph="worker"
        glyphScale={0.8}
        label={copy.consumer}
        fontSize={11}
        tone={failing ? "fail" : undefined}
      />
      {state.fixed ? (
        <Label x={CONSUMER[0]} y={94} size={10} weight={600} tone="on">
          {copy.fix}
        </Label>
      ) : null}
      {params.redrivePolicy ? (
        <Node
          x={DLQ[0]}
          y={DLQ[1]}
          w={W}
          h={H}
          radius={8}
          role="queue"
          glyph="queue"
          glyphScale={0.8}
          label={copy.dlqTitle}
          fontSize={11}
          tone={state.alarm ? "fail" : undefined}
        />
      ) : null}
      {flights.map((flight) => (
        <Packet
          key={`${flight.id}-${flight.hop}`}
          points={LANES[flight.hop]}
          t={flight.t}
          tone={flight.tone}
          r={4}
          {...(flight.failed && flight.t > 0.85 ? { mark: "x" as const } : {})}
        />
      ))}

      <LogStrip
        x={96}
        y={112}
        w={140}
        h={16}
        slots={MESSAGES.length}
        gap={3}
        cells={queueCells(state)}
        textSize={9}
      />
      {bad && bad.receiveCount > 0 ? (
        <Label x={96} y={144} anchor="start" size={9} mono tone="fail">
          {`${BAD_MESSAGE} ${copy.receiveCountTip(bad.receiveCount)}`}
        </Label>
      ) : null}

      {params.redrivePolicy ? (
        <>
          <LogStrip
            x={104}
            y={164}
            w={50}
            h={16}
            slots={2}
            gap={3}
            cells={state.deadLetter.map((message) => ({ tone: "fail", text: message.body }))}
            textSize={9}
          />
          {state.alarm ? (
            <Label x={166} y={172} anchor="start" size={11} weight={650} tone="fail">
              {copy.alarmOn}
            </Label>
          ) : null}
          <Label x={104} y={198} anchor="start" size={9} mono>
            {`${CONFIG_NAMES.maxReceiveCount} ${params.maxReceiveCount}`}
          </Label>
        </>
      ) : null}

      <Label x={232} y={34} anchor="start" size={10}>
        {copy.processed}
      </Label>
      <LogStrip
        x={232}
        y={42}
        w={110}
        h={16}
        slots={MESSAGES.length}
        gap={2}
        cells={processedCells(state, redriven)}
        textSize={8}
      />
      <Label x={232} y={80} anchor="start" size={10} tone={wait.done ? "on" : "block"}>
        {`${copy.wait} ${copy.stepN(Math.round(wait.ms / STEP_MS))}`}
      </Label>

      {ended ? (
        <Label
          x={342}
          y={228}
          anchor="end"
          size={12}
          weight={700}
          tone={OUTCOME_TONE[trace.outcome]}
        >
          {copy.outcomes[trace.outcome]}
        </Label>
      ) : caption ? (
        <Label x={342} y={228} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      ) : null}
    </Diagram>
  );
}
