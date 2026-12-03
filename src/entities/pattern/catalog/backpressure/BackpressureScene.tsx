import { COPY } from "@/entities/pattern/catalog/backpressure/copy";
import { activity, bufferCells, flightShare } from "@/entities/pattern/catalog/backpressure/stage";
import {
  replayScene,
  type BackpressureScene as Scene,
} from "@/entities/pattern/catalog/backpressure/story";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { GRID, INK, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 214;
const Y = 58;
const PRODUCER = { x: 36, w: 56, h: 40 } as const;
const BUFFER = { x: 158, w: 120, slots: 12 } as const;
const CONSUMER = { x: 314, w: 56, h: 40 } as const;
const CHART = { x: 20, y: 130, w: 312, h: 44 } as const;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2000;

/**
 * One fixed run of the backpressure model, looping with no controls: the producer, the link
 * (items going right, request(1) signals coming back in credit runs), the buffer in front of the
 * consumer, and the buffer length over time.
 */
export function BackpressureScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const ended = time >= scene.runMs;
  const sim = replayScene(scene, Math.min(time, scene.runMs));
  const { mode, highWaterMark } = sim.params;
  const credit = mode === "credit";
  const bounded = mode === "block" || mode === "drop";
  const cells = bufferCells(sim, BUFFER.slots);
  const now = activity(sim);
  const droppedRate = sim.rate("dropped", 500);

  const linkStart = PRODUCER.x + PRODUCER.w / 2 + 3;
  const linkEnd = BUFFER.x - 4;
  const itemLane: Point[] = credit
    ? [
        [linkStart, Y - 7],
        [linkEnd, Y - 7],
      ]
    : [
        [linkStart, Y],
        [linkEnd, Y],
      ];
  const requestLane: Point[] = [
    [linkEnd, Y + 9],
    [linkStart, Y + 9],
  ];
  const cellW = (BUFFER.w - 2 * (BUFFER.slots - 1)) / BUFFER.slots;
  const markX = BUFFER.x + BUFFER.w - highWaterMark * (cellW + 2) + 1;
  const producerTone: Tone | undefined = sim.waiting ? "block" : undefined;
  const bufferTone: Tone = cells.overflow > 0 ? "fail" : "on";

  const samples = sim.history;
  const chartX = (ms: number) => CHART.x + (ms / scene.runMs) * CHART.w;
  const chartY = (value: number) =>
    CHART.y + CHART.h - (Math.min(value, scene.chartMax) / scene.chartMax) * CHART.h;
  const line = samples.map((s) => `${chartX(s.atMs)},${chartY(s.buffer)}`).join(" ");

  const outcome =
    mode === "drop"
      ? copy.dropOutcome(sim.counters.dropped)
      : sim.params.window === 2 && credit
        ? copy.rateOutcome(sim.rate("consumed"), sim.idlePercent)
        : copy.outcome(sim.buffer.length, sim.lastWaitMs);
  const outcomeTone: Tone =
    mode === "unbounded" ? "fail" : mode === "drop" || sim.params.window === 2 ? "block" : "on";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Lane points={itemLane} tone="on" weight={1.4} />
      {credit ? <Lane points={requestLane} tone="probe" weight={1.2} dashed /> : null}
      {credit
        ? sim.flights.map((flight, index) => (
            <Packet
              key={`${flight.kind}${index}`}
              points={flight.kind === "item" ? itemLane : requestLane}
              t={flightShare(flight, sim.now)}
              r={3}
              tone={flight.kind === "item" ? "on" : "probe"}
            />
          ))
        : null}
      <Node
        x={PRODUCER.x}
        y={Y}
        w={PRODUCER.w}
        h={PRODUCER.h}
        radius={8}
        role="service"
        glyph="service"
        glyphScale={0.7}
        label={copy.producer}
        fontSize={10}
        {...(producerTone ? { tone: producerTone } : {})}
      />
      <Label x={PRODUCER.x} y={Y + PRODUCER.h / 2 + 10} size={10} mono tone="on">
        {copy.rate(sim.rate("produced"))}
      </Label>
      {credit ? (
        <Label x={(linkStart + linkEnd) / 2} y={Y + 22} size={9} tone="probe">
          {copy.request}
        </Label>
      ) : null}
      {credit ? (
        <Label x={(linkStart + linkEnd) / 2} y={Y - 18} size={9} mono tone="probe">
          {copy.demand(sim.credits)}
        </Label>
      ) : null}

      <Label x={BUFFER.x + BUFFER.w / 2} y={Y - 20} size={10} tone={bufferTone} mono>
        {cells.overflow > 0
          ? `${copy.buffer(sim.buffer.length)} (${copy.more(cells.overflow)})`
          : copy.buffer(sim.buffer.length)}
      </Label>
      <Cells x={BUFFER.x} y={Y - 7} w={BUFFER.w} h={14} slots={BUFFER.slots} tones={cells.tones} />
      {bounded ? (
        <>
          <line
            x1={markX - 2}
            x2={markX - 2}
            y1={Y - 11}
            y2={Y + 11}
            stroke={INK}
            strokeWidth={1}
            strokeDasharray="2 2"
          />
          <Label x={markX - 2} y={Y + 20} size={9} mono>
            {copy.highWaterMark(highWaterMark)}
          </Label>
        </>
      ) : null}
      {mode === "drop" ? (
        <>
          <Lane
            points={[
              [BUFFER.x - 10, Y + 2],
              [BUFFER.x - 10, Y + 30],
            ]}
            tone={droppedRate > 0 ? "block" : "idle"}
            weight={1.6}
          />
          <Label x={BUFFER.x - 14} y={Y + 40} size={9} mono anchor="end" tone="block">
            {copy.dropped(droppedRate)}
          </Label>
        </>
      ) : null}
      <Lane
        points={[
          [BUFFER.x + BUFFER.w + 3, Y],
          [CONSUMER.x - CONSUMER.w / 2 - 3, Y],
        ]}
        tone="on"
        weight={1.4}
      />
      <Node
        x={CONSUMER.x}
        y={Y}
        w={CONSUMER.w}
        h={CONSUMER.h}
        radius={8}
        role="worker"
        glyph="worker"
        glyphScale={0.7}
        label={copy.consumer}
        fontSize={10}
        {...(sim.working ? {} : { tone: "idle" as const })}
      />
      <Label x={CONSUMER.x} y={Y + CONSUMER.h / 2 + 10} size={10} mono tone="on">
        {copy.rate(sim.rate("consumed"))}
      </Label>

      <Label x={CHART.x} y={CHART.y - 9} size={10} anchor="start">
        {copy.chart}
      </Label>
      <Label x={CHART.x + CHART.w} y={CHART.y - 9} size={9} anchor="end" mono>
        {String(scene.chartMax)}
      </Label>
      <line
        x1={CHART.x}
        x2={CHART.x + CHART.w}
        y1={CHART.y + CHART.h}
        y2={CHART.y + CHART.h}
        stroke={GRID}
      />
      {bounded ? (
        <line
          x1={CHART.x}
          x2={CHART.x + CHART.w}
          y1={chartY(highWaterMark)}
          y2={chartY(highWaterMark)}
          stroke={INK}
          strokeWidth={0.8}
          strokeDasharray="3 3"
        />
      ) : null}
      {samples.length > 1 ? (
        <polyline points={line} fill="none" stroke={toneColor(bufferTone)} strokeWidth={1.6} />
      ) : null}
      <Label x={CHART.x} y={CHART.y + CHART.h + 10} size={10} anchor="start" mono>
        {copy.seconds(0)}
      </Label>
      <Label x={CHART.x + CHART.w} y={CHART.y + CHART.h + 10} size={10} anchor="end" mono>
        {copy.seconds(scene.runMs / 1000)}
      </Label>

      {ended ? (
        <Label x={WIDTH - 10} y={202} anchor="end" size={12} weight={700} tone={outcomeTone}>
          {outcome}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={202} anchor="end" size={11} tone="on">
          {copy.caption[now]}
        </Label>
      )}
    </Diagram>
  );
}
