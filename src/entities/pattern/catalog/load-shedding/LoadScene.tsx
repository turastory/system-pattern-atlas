import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/load-shedding/copy";
import { BUCKET_MS } from "@/entities/pattern/catalog/load-shedding/simulation";
import {
  capacityRps,
  flowDots,
  goodputTone,
  latencyTone,
  queueCells,
  recentRates,
  workerPermits,
} from "@/entities/pattern/catalog/load-shedding/stage";
import {
  goodputBetween,
  playMs,
  SceneReplay,
  type LoadScene as Scene,
} from "@/entities/pattern/catalog/load-shedding/story";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { GRID, INK, MUTED, toneColor, type Tone } from "@/shared/sim/palette";
import { PermitPool } from "@/shared/sim/permits";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 222;
const Y = 56;
const CLIENT = { x: 30, w: 48, h: 40 } as const;
const GATE = { x: 94, w: 40, h: 32 } as const;
const QUEUE = { x: 126, w: 110, slots: 12 } as const;
const WORKERS = { x: 248, w: 60, h: 34 } as const;
const CHART = { x: 20, y: 130, w: 312, h: 46 } as const;
const CHART_MAX = 240;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/**
 * One fixed run of the load shedding model, looping like a card thumbnail with no controls:
 * clients, Envoy's gate when the run has one, the server's queue (red cells: the client already
 * left) and workers, the current rates, and goodput per second against what was offered. The
 * run is advanced forward between frames (the queue without shedding holds hundreds of
 * requests) and restarted when the loop wraps.
 */
export function LoadScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const play = playMs(scene);
  const time = useLoopTime(play + HOLD_MS, play);
  const ended = time >= play;
  const shownMs = Math.min(time, play) * scene.speed;
  // One replay per scene; it only moves forward, so a frame costs a few ticks.
  const [replay] = useState(() => new SceneReplay(scene));
  const sim = replay.at(shownMs);

  const gated = sim.params.mode === "adaptive-concurrency";
  const rates = recentRates(sim);
  const capacity = capacityRps(sim.params);
  const cells = queueCells(sim, QUEUE.slots);
  const shedding = rates.shed > 0;
  const wasting = sim.workers.some((request) => request?.abandoned);
  const controller = sim.controller;
  const measuring = controller?.gauges.minRttCalculationActive ?? false;
  const shownNow = sim.now - scene.warmupMs;

  const inLane: Point[] = [
    [CLIENT.x + CLIENT.w / 2 + 2, Y],
    [(gated ? GATE.x - GATE.w / 2 : QUEUE.x) - 3, Y],
  ];
  const gateLane: Point[] = [
    [GATE.x + GATE.w / 2 + 2, Y],
    [QUEUE.x - 3, Y],
  ];
  const shedFrom: Point = gated ? [GATE.x, Y + GATE.h / 2 + 1] : [QUEUE.x + QUEUE.w + 4, Y + 8];
  const shedLane: Point[] = [shedFrom, [shedFrom[0], Y + 30]];

  const caption = wasting
    ? copy.story.wasting
    : measuring && shedding
      ? copy.status.minRtt
      : shedding
        ? gated
          ? copy.story.rejecting
          : copy.story.dropping
        : rates.offered > capacity
          ? copy.status.surge(`${(shownNow / 1000).toFixed(1)}s`)
          : copy.story.healthy;
  const outcome = scene.overload
    ? copy.story.outcome(
        goodputBetween(scene, sim.buckets, scene.overload.fromMs, scene.overload.toMs),
        goodputBetween(scene, sim.buckets, scene.overload.toMs, scene.shownMs),
      )
    : copy.story.minRttOutcome(sim.counters.rejected, sim.counters.ok);
  const outcomeTone: Tone = scene.overload
    ? goodputBetween(scene, sim.buckets, scene.overload.fromMs, scene.overload.toMs) <
      0.5 * capacity * ((scene.overload.toMs - scene.overload.fromMs) / 1000)
      ? "fail"
      : "on"
    : "block";

  const columns = Math.round(scene.shownMs / BUCKET_MS);
  const colW = CHART.w / columns;
  const shown = sim.buckets.filter((bucket) => bucket.startMs >= scene.warmupMs);
  const barY = (perSecond: number) =>
    CHART.y + CHART.h - (Math.min(perSecond, CHART_MAX) / CHART_MAX) * CHART.h;
  const capacityY = barY(capacity);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Lane points={inLane} tone="on" weight={rates.offered > capacity ? 2.4 : 1.4} />
      {flowDots(rates.offered, time, 900).map((t, index) => (
        <Packet key={`in${index}`} points={inLane} t={t} r={3} />
      ))}
      {gated ? (
        <>
          <Lane points={gateLane} tone="on" weight={1.4} />
          <Node
            x={GATE.x}
            y={Y}
            w={GATE.w}
            h={GATE.h}
            radius={6}
            role="gate"
            label={copy.story.envoy}
            fontSize={10}
            {...(shedding ? { tone: "block" as const } : {})}
          />
          {controller ? (
            <Label
              x={GATE.x}
              y={Y - GATE.h / 2 - 9}
              size={10}
              tone={measuring ? "block" : "idle"}
              mono
            >
              {copy.story.limit(controller.concurrencyLimit)}
            </Label>
          ) : null}
        </>
      ) : null}
      {sim.params.mode !== "none" ? (
        <Lane points={shedLane} tone={shedding ? "block" : "idle"} weight={shedding ? 2 : 1.2} />
      ) : null}
      <Node
        x={CLIENT.x}
        y={Y}
        w={CLIENT.w}
        h={CLIENT.h}
        radius={8}
        role="client"
        glyph="client"
        glyphScale={0.7}
        label={copy.clients}
        fontSize={10}
      />
      <Label
        x={QUEUE.x + QUEUE.w / 2}
        y={Y - 18}
        size={10}
        tone={cells.stale > 0 ? "fail" : "idle"}
      >
        {copy.waiting(sim.queue.length)}
      </Label>
      <Cells x={QUEUE.x} y={Y - 7} w={QUEUE.w} h={14} slots={QUEUE.slots} tones={cells.tones} />
      <Label x={WORKERS.x + WORKERS.w / 2} y={Y - WORKERS.h / 2 - 9} size={10}>
        {copy.workers(sim.params.workers)}
      </Label>
      <PermitPool
        x={WORKERS.x}
        y={Y - WORKERS.h / 2}
        w={WORKERS.w}
        h={WORKERS.h}
        size={sim.params.workers}
        rows={2}
        pad={3}
        gap={2}
        permits={workerPermits(sim)}
        {...(wasting ? { tone: "fail" as const } : {})}
      />
      <Lane
        points={[
          [WORKERS.x + WORKERS.w + 2, Y],
          [WIDTH - 8, Y],
        ]}
        tone={goodputTone(rates, capacity)}
        weight={1.4}
      />

      <Label x={10} y={106} size={10} anchor="start" mono>
        {`${copy.offered} ${copy.perSecond(rates.offered)}`}
      </Label>
      <Label x={92} y={106} size={10} anchor="start" tone={goodputTone(rates, capacity)} mono>
        {`${copy.goodput} ${copy.perSecond(rates.ok)}`}
      </Label>
      <Label
        x={182}
        y={106}
        size={10}
        anchor="start"
        tone={latencyTone(rates.latencyP90, sim.params.clientTimeoutMs)}
        mono
      >
        {`p90 ${copy.ms(rates.latencyP90)}`}
      </Label>
      <Label x={290} y={106} size={10} anchor="start" tone={shedding ? "block" : "idle"} mono>
        {copy.shed(rates.shed)}
      </Label>

      <Label x={CHART.x} y={CHART.y - 8} size={10} anchor="start">
        {copy.goodputTitle}
      </Label>
      {shown.map((bucket) => {
        const index = Math.round((bucket.startMs - scene.warmupMs) / BUCKET_MS);
        const x = CHART.x + index * colW + 0.5;
        const width = Math.max(0.5, colW - 1);
        const perSecond = (count: number) => (count * 1000) / BUCKET_MS;
        const okY = barY(perSecond(bucket.counters.ok));
        const offeredY = barY(perSecond(bucket.counters.offered));
        return (
          <g key={bucket.startMs}>
            <rect
              x={x}
              y={offeredY}
              width={width}
              height={CHART.y + CHART.h - offeredY}
              fill={GRID}
            />
            <rect
              x={x}
              y={okY}
              width={width}
              height={CHART.y + CHART.h - okY}
              fill={
                bucket.counters.ok === 0 && bucket.counters.offered > 0 ? toneColor("fail") : MUTED
              }
            />
          </g>
        );
      })}
      <line
        x1={CHART.x}
        x2={CHART.x + CHART.w}
        y1={capacityY}
        y2={capacityY}
        stroke={INK}
        strokeWidth={0.8}
        strokeDasharray="3 3"
      />
      <Label x={CHART.x + CHART.w} y={capacityY - 7} size={9} anchor="end">
        {copy.story.capacity}
      </Label>
      <Label x={CHART.x} y={CHART.y + CHART.h + 10} size={10} anchor="start" mono>
        {copy.story.seconds(0)}
      </Label>
      <Label x={CHART.x + CHART.w} y={CHART.y + CHART.h + 10} size={10} anchor="end" mono>
        {copy.story.seconds(scene.shownMs / 1000)}
      </Label>

      {ended ? (
        <Label x={WIDTH - 10} y={208} anchor="end" size={12} weight={700} tone={outcomeTone}>
          {outcome}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={208} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      )}
    </Diagram>
  );
}
