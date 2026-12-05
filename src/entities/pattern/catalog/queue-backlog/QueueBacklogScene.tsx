import { COPY } from "@/entities/pattern/catalog/queue-backlog/copy";
import { runFor } from "@/entities/pattern/catalog/queue-backlog/simulation";
import { laneDots, queueCells, seconds } from "@/entities/pattern/catalog/queue-backlog/stage";
import type { BacklogScene } from "@/entities/pattern/catalog/queue-backlog/story";
import { drainTimeMs } from "@/snippets/queue-backlog/backlog";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 238;
const Y = 62;
const NODE = { w: 62, h: 40 } as const;
const PRODUCER_X = 34;
const CONSUMER_X = 316;
const QUEUE = { x: 82, w: 180, h: 18, slots: 20 } as const;
const IN_LANE: Point[] = [
  [PRODUCER_X + NODE.w / 2 + 2, Y],
  [QUEUE.x - 3, Y],
];
const OUT_LANE: Point[] = [
  [QUEUE.x + QUEUE.w + 3, Y],
  [CONSUMER_X - NODE.w / 2 - 3, Y],
];
const CHART = { x: 34, w: 300, top: 124, bottom: 192 } as const;
const SAMPLE_MS = 50;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 1500;

/**
 * One fixed run of the queue backlog model, looping with no controls: the producer, the queue
 * as a row of cells (oldest next to the consumer, red once past the caller's deadline) and the
 * consumers, with the queue length over the run below (the burst shaded, the deadline's worth
 * of messages dashed). Little scenes print L, λ and W instead of the recovery.
 */
export function QueueBacklogScene({ scene }: { readonly scene: BacklogScene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const run = runFor(scene.params);
  const now = Math.min(time, scene.runMs);
  const ended = time >= scene.runMs;
  const isLittle = scene.kind === "little";
  const { burst, deadlineMs, ttlMs } = run.params;

  const arrival = run.arrivalRate(now);
  const process = run.processRate(now);
  const length = run.queueLength(now);
  const perCell = isLittle ? 1 : 10;
  const tones = queueCells(run, now, QUEUE.slots, perCell);
  const consumers = Math.round(process / (1000 / run.params.serviceMs));
  const inBurst = burst !== undefined && now >= burst.fromMs && now < burst.toMs;

  const series = Array.from({ length: Math.floor(now / SAMPLE_MS) + 1 }, (_, index) =>
    isLittle ? (run.inSystemAt[index * SAMPLE_MS] ?? 0) : run.queueLength(index * SAMPLE_MS),
  );
  const max = isLittle ? 30 : 250;
  const x = (ms: number) => CHART.x + (ms / scene.runMs) * CHART.w;
  const y = (value: number) =>
    CHART.bottom - (Math.min(value, max) / max) * (CHART.bottom - CHART.top);
  const line = series
    .map((value, index) => `${index === 0 ? "M" : "L"}${x(index * SAMPLE_MS)} ${y(value)}`)
    .join("");
  const deadlineQueue =
    !isLittle && deadlineMs !== undefined ? (process * deadlineMs) / 1000 : undefined;

  const status = (() => {
    if (isLittle) {
      const stats = run.little(Math.max(1, now));
      return copy.little(
        stats.inSystem.toFixed(1),
        stats.arrivalPerSecond.toFixed(0),
        stats.timeInSystemMs.toFixed(0),
        ((stats.arrivalPerSecond * stats.timeInSystemMs) / 1000).toFixed(1),
      );
    }
    if (!burst || now < burst.fromMs) return "";
    if (inBurst) return copy.status.burst;
    const recovered = run.recoveredAt(burst.toMs);
    if (recovered !== null && recovered <= now)
      return copy.status.recovered(seconds(recovered - burst.toMs));
    if (ended)
      return copy.status.stillBehind(
        seconds(drainTimeMs(length, run.arrivalRate(now), run.processRate(now))),
      );
    return copy.status.draining(seconds(now - burst.toMs), length);
  })();
  const totals = run.totals(0, Infinity, now);
  const showOutcome = ended && !isLittle && (deadlineMs !== undefined || ttlMs !== undefined);
  const recoveredNow = (() => {
    if (!burst) return true;
    const recovered = run.recoveredAt(burst.toMs);
    return recovered !== null && recovered <= now;
  })();

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Lane points={IN_LANE} tone={inBurst ? "block" : "on"} weight={inBurst ? 3 : 1.6} />
      {laneDots(arrival, time).map((t, dot) => (
        <Packet key={dot} points={IN_LANE} t={t} tone={inBurst ? "block" : "on"} r={2.4} />
      ))}
      <Lane points={OUT_LANE} tone={length > 0 ? "on" : "idle"} />
      {laneDots(length > 0 ? process : Math.min(process, arrival), time).map((t, dot) => (
        <Packet key={dot} points={OUT_LANE} t={t} r={2.4} />
      ))}
      <Node
        x={PRODUCER_X}
        y={Y}
        w={NODE.w}
        h={NODE.h}
        radius={7}
        role="client"
        glyph="client"
        glyphScale={0.7}
        label={copy.producer}
        fontSize={10}
      />
      <Node
        x={CONSUMER_X}
        y={Y}
        w={NODE.w}
        h={NODE.h}
        radius={7}
        role="worker"
        glyph="worker"
        glyphScale={0.7}
        label={copy.consumer(consumers)}
        fontSize={9}
      />
      <Label
        x={PRODUCER_X}
        y={Y - NODE.h / 2 - 10}
        size={10}
        mono
        tone={inBurst ? "block" : "idle"}
      >
        {copy.arrival(arrival)}
      </Label>
      <Label x={CONSUMER_X} y={Y - NODE.h / 2 - 10} size={10} mono>
        {copy.process(process)}
      </Label>
      <Cells
        x={QUEUE.x}
        y={Y - QUEUE.h / 2}
        w={QUEUE.w}
        h={QUEUE.h}
        slots={QUEUE.slots}
        tones={tones}
      />
      <Label
        x={QUEUE.x + QUEUE.w / 2}
        y={Y - QUEUE.h / 2 - 10}
        size={11}
        weight={700}
        mono
        tone={tones.includes("fail") ? "fail" : length > QUEUE.slots ? "block" : "on"}
      >
        {copy.queue(length)}
      </Label>
      <Label x={QUEUE.x + QUEUE.w / 2} y={Y + QUEUE.h / 2 + 11} size={10} mono>
        {copy.oldest(seconds(run.oldestAge(now)))}
      </Label>

      <Label x={CHART.x} y={CHART.top - 12} anchor="start" size={10}>
        {isLittle ? copy.inSystem : copy.chart}
      </Label>
      {burst && now > burst.fromMs ? (
        <rect
          x={x(burst.fromMs)}
          y={CHART.top}
          width={Math.max(0, x(Math.min(now, burst.toMs)) - x(burst.fromMs))}
          height={CHART.bottom - CHART.top}
          fill={toneColor("block")}
          opacity={0.12}
        />
      ) : null}
      <path d={`M${CHART.x} ${CHART.bottom}H${CHART.x + CHART.w}`} stroke={WIRE} strokeWidth={1} />
      <Label x={CHART.x - 4} y={CHART.top} anchor="end" size={9} mono>
        {max}
      </Label>
      {deadlineQueue !== undefined ? (
        <>
          <path
            d={`M${CHART.x} ${y(deadlineQueue)}H${CHART.x + CHART.w}`}
            stroke={toneColor("fail")}
            strokeWidth={1}
            strokeDasharray="3 2"
          />
          <Label x={CHART.x + CHART.w} y={CHART.top - 12} anchor="end" size={9} tone="fail">
            {copy.deadlineLine}
          </Label>
        </>
      ) : null}
      {series.length > 1 ? (
        <path
          d={line}
          fill="none"
          stroke={toneColor(isLittle ? "on" : "block")}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
      ) : null}
      {Array.from({ length: Math.floor(scene.runMs / 1000) + 1 }, (_, second) => (
        <Label key={second} x={x(second * 1000)} y={CHART.bottom + 11} size={9} mono>
          {`${second}s`}
        </Label>
      ))}

      {showOutcome ? (
        <Label
          x={WIDTH - 10}
          y={HEIGHT - 12}
          anchor="end"
          size={11}
          weight={700}
          tone={recoveredNow && totals.late === 0 ? "on" : "fail"}
        >
          {`${status}, ${copy.status.outcome(totals.late, totals.dropped)}`}
        </Label>
      ) : (
        <Label
          x={WIDTH - 10}
          y={HEIGHT - 12}
          anchor="end"
          size={11}
          weight={ended ? 700 : 400}
          tone={ended && !isLittle && !recoveredNow ? "fail" : "on"}
        >
          {status}
        </Label>
      )}
    </Diagram>
  );
}
