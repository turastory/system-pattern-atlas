import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/hedged-requests/copy";
import { REPLICAS, type ReplicaId } from "@/entities/pattern/catalog/hedged-requests/simulation";
import {
  copyMarks,
  latencyBars,
  REPLICA_TONE,
  replicaState,
  TIME_SCALE,
} from "@/entities/pattern/catalog/hedged-requests/stage";
import {
  SceneReplay,
  type HedgeScene as Scene,
} from "@/entities/pattern/catalog/hedged-requests/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { FAINT, GRID, MUTED, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 240;
const CLIENT = { x: 50, y: 70, w: 70, h: 46 } as const;
const REPLICA = { x: 296, w: 76, h: 32 } as const;
const REPLICA_Y: Record<ReplicaId, number> = { A: 26, B: 70, C: 114 };
/** Latency bars: one per read on the run's time axis, height by latency up to MAX_MS. */
const STRIP = { x: 22, w: 310, base: 214, h: 50 } as const;
const MAX_MS = 1000;
/** How long the finished run stays on screen before the loop starts over, in real ms. */
const HOLD_MS = 1000;

const lane = (replica: ReplicaId): readonly Point[] => [
  [CLIENT.x + CLIENT.w / 2 + 2, CLIENT.y],
  [REPLICA.x - REPLICA.w / 2 - 3, REPLICA_Y[replica]],
];

/**
 * One fixed run of the hedged requests model, looping with no controls: the client on the left
 * sends each read to a replica (grey) and, when hedging, a copy to another (blue); copies wait in
 * a short line at the replica and come back. Under it every read of the run is a bar as tall as
 * its latency, blue when a hedge answered. The caption says what is happening; the slowest read
 * and the extra attempts appear once the run ends.
 */
export function HedgeScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const runRealMs = scene.runMs / TIME_SCALE;
  const time = useLoopTime(runRealMs + HOLD_MS, runRealMs);
  const [replay] = useState(() => new SceneReplay(scene));
  replay.at(time * TIME_SCALE);
  const { sim } = replay;
  const ended = time >= runRealMs;
  const delay = scene.params.hedgingDelayMs;
  const marks = copyMarks(sim);
  const bars = latencyBars(sim);
  const extra = Math.round(sim.extraLoad() * 100);
  const barX = (ms: number) => STRIP.x + (ms / scene.runMs) * STRIP.w;
  const barW = Math.max(2, (STRIP.w * scene.params.intervalMs) / scene.runMs - 3);
  const barH = (ms: number) => (Math.min(ms, MAX_MS) / MAX_MS) * STRIP.h;

  const paused = REPLICAS.find((replica) => sim.isPaused(replica));
  const refusing = sim.reads.some((read) => read.refused > 0 && read.doneAt === null);
  const hedging = marks.some((mark) => mark.tone === "probe");
  const caption =
    delay === null
      ? paused
        ? copy.waiting(paused)
        : copy.noHedge
      : delay === 0
        ? copy.allAtOnce
        : refusing
          ? copy.refused
          : hedging
            ? copy.hedging
            : copy.normal;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {REPLICAS.map((replica) => {
        const busy = marks.filter((mark) => mark.replica === replica && mark.phase !== "wait");
        const tone = busy.some((mark) => mark.tone === "probe")
          ? "probe"
          : busy.length > 0
            ? "on"
            : "idle";
        return <Lane key={replica} points={lane(replica)} tone={tone} weight={1.3} />;
      })}
      <Node
        x={CLIENT.x}
        y={CLIENT.y}
        w={CLIENT.w}
        h={CLIENT.h}
        radius={8}
        role="client"
        glyph="client"
        glyphScale={0.8}
        label={copy.client}
        fontSize={10.5}
      />
      {REPLICAS.map((replica) => {
        const state = replicaState(sim, replica);
        const status = state === "paused" ? copy.paused : state === "slow" ? copy.slow : null;
        return (
          <Node
            key={replica}
            x={REPLICA.x}
            y={REPLICA_Y[replica]}
            w={REPLICA.w}
            h={REPLICA.h}
            radius={7}
            role="service"
            tone={REPLICA_TONE[state]}
            label={status ? `${replica} ${status}` : copy.replica(replica)}
            fontSize={10}
          />
        );
      })}
      {marks.map((mark) => {
        const points = lane(mark.replica);
        if (mark.phase === "wait") {
          const [end] = points.slice(-1);
          if (!end) return null;
          return (
            <circle
              key={mark.id}
              cx={end[0] - 6 - mark.slot * 9}
              cy={end[1] + 9}
              r={3.6}
              fill={mark.tone === "probe" ? toneColor("probe") : MUTED}
            />
          );
        }
        return (
          <Packet
            key={mark.id}
            points={points}
            t={mark.phase === "out" ? mark.t : 1 - mark.t}
            tone={mark.tone}
            r={4}
          />
        );
      })}
      <Label x={CLIENT.x} y={CLIENT.y + CLIENT.h / 2 + 12} size={10} mono tone="on">
        {copy.extra(extra)}
      </Label>

      <Label x={STRIP.x} y={STRIP.base - STRIP.h - 10} anchor="start" size={10}>
        {copy.latency}
      </Label>
      <path d={`M${STRIP.x} ${STRIP.base + 0.5}H${STRIP.x + STRIP.w}`} stroke={GRID} />
      {delay !== null && delay > 0 ? (
        <g>
          <path
            d={`M${STRIP.x} ${STRIP.base - barH(delay)}H${STRIP.x + STRIP.w}`}
            stroke={toneColor("probe")}
            strokeDasharray="3 3"
            strokeWidth={1}
          />
          <Label
            x={STRIP.x + STRIP.w}
            y={STRIP.base - STRIP.h - 10}
            anchor="end"
            size={9.5}
            mono
            tone="probe"
          >
            {copy.delayLine(delay)}
          </Label>
        </g>
      ) : null}
      {bars.map((bar) => {
        const h = Math.max(1.5, barH(bar.latencyMs));
        return (
          <rect
            key={bar.id}
            x={barX(bar.startAt)}
            y={STRIP.base - h}
            width={barW}
            height={h}
            rx={1}
            fill={bar.tone === "probe" ? toneColor("probe") : bar.done ? FAINT : "none"}
            stroke={bar.done ? "none" : MUTED}
            strokeWidth={1}
          />
        );
      })}

      {ended ? (
        <Label x={WIDTH - 10} y={HEIGHT - 10} anchor="end" size={12} weight={700} tone="on">
          {copy.outcome(sim.maxLatency(), extra)}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={HEIGHT - 10} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      )}
    </Diagram>
  );
}
