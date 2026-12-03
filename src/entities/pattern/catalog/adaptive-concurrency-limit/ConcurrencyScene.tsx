import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/adaptive-concurrency-limit/copy";
import {
  caption,
  chartPath,
  chartY,
  latencyTone,
  outcome,
  workerPermits,
  type ChartBox,
} from "@/entities/pattern/catalog/adaptive-concurrency-limit/stage";
import {
  sceneRuns,
  type ConcurrencyScene as Scene,
} from "@/entities/pattern/catalog/adaptive-concurrency-limit/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import { GRID, INK, MUTED, toneColor } from "@/shared/sim/palette";
import { PermitPool } from "@/shared/sim/permits";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const ROW_H = 136;
const CLIENT = { x: 28, w: 40, h: 30 } as const;
const GATE = { x: 108, w: 64, h: 28 } as const;
const POOL = { x: 176, w: 84, h: 34 } as const;
const LIMIT_BOX = { x: 10, w: 156, h: 30 } as const;
const LATENCY_BOX = { x: 186, w: 156, h: 30 } as const;
/** Latency of a request that meets no queue at the start of every run. */
const BASELINE_MS = 50;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/**
 * One fixed run per row of the adaptive concurrency model, looping like a card thumbnail with
 * no controls: the client, the limiter with its current limit and the requests it rejects, the
 * server's workers (busy ones filled) and queue, the current p90 latency and throughput, and
 * the limit and p90 latency drawn up to now (dashed: 50 ms with no queue, and the AIMD timeout).
 * The caption names the server's workers and service time; the ending gives each row's p90 and
 * throughput after the change.
 */
export function ConcurrencyScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const [runs] = useState(() => sceneRuns(scene));
  const now = Math.min(time, scene.runMs);
  const ended = time >= scene.runMs;
  const height = scene.rows.length * ROW_H + 24;
  const latencyTitle =
    scene.timeoutMs === undefined
      ? `${copy.latencyChart}, ${copy.ms(BASELINE_MS)}`
      : `${copy.latencyChart}, ${copy.ms(BASELINE_MS)}, ${copy.timeout} ${copy.ms(scene.timeoutMs)}`;

  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {scene.rows.map((row, index) => {
        const run = runs[index];
        if (!run) return null;
        const top = index * ROW_H;
        const cy = top + 44;
        const frame = run.at(now);
        const rejecting = frame.rejectedRps > 0;
        const limitBox: ChartBox = { ...LIMIT_BOX, y: top + 96 };
        const latencyBox: ChartBox = { ...LATENCY_BOX, y: top + 96 };
        const refLines = [
          { ms: BASELINE_MS, tone: "idle" as const },
          ...(scene.timeoutMs === undefined
            ? []
            : [{ ms: scene.timeoutMs, tone: "block" as const }]),
        ];
        return (
          <g key={row.label}>
            <Label x={10} y={top + 12} anchor="start" size={11} tone="on" weight={600}>
              {copy.rows[row.label]}
            </Label>
            <Lane
              points={[
                [CLIENT.x + CLIENT.w / 2 + 2, cy],
                [GATE.x - GATE.w / 2 - 3, cy],
              ]}
              tone="on"
              weight={1.4}
            />
            <Node
              x={CLIENT.x}
              y={cy}
              w={CLIENT.w}
              h={CLIENT.h}
              radius={7}
              role="client"
              glyph="client"
              glyphScale={0.7}
            />
            <Lane
              points={[
                [GATE.x, cy + GATE.h / 2 + 1],
                [GATE.x, cy + 26],
              ]}
              tone={rejecting ? "block" : "idle"}
              weight={rejecting ? 1.8 : 1}
            />
            <Label
              x={GATE.x - 5}
              y={cy + 27}
              anchor="end"
              size={10}
              tone={rejecting ? "block" : "idle"}
              mono
            >
              {copy.rejected(Math.round(frame.rejectedRps))}
            </Label>
            <Lane
              points={[
                [GATE.x + GATE.w / 2 + 2, cy],
                [POOL.x - 3, cy],
              ]}
              tone="on"
              weight={1.4}
            />
            <Node x={GATE.x} y={cy} w={GATE.w} h={GATE.h} radius={6} role="gate" />
            <Label x={GATE.x} y={cy} size={11} tone="on" weight={600} mono>
              {copy.limit(frame.limit)}
            </Label>
            <Label x={POOL.x + POOL.w / 2} y={cy - POOL.h / 2 - 8} size={10} mono>
              {copy.workers(frame.workers)}
            </Label>
            <PermitPool
              x={POOL.x}
              y={cy - POOL.h / 2}
              w={POOL.w}
              h={POOL.h}
              size={frame.workers}
              rows={4}
              pad={3}
              gap={1.5}
              permits={workerPermits(frame)}
            />
            <Label
              x={POOL.x + POOL.w / 2}
              y={cy + POOL.h / 2 + 9}
              size={10}
              tone={frame.queued > 8 ? "block" : "idle"}
              mono
            >
              {copy.waiting(frame.queued)}
            </Label>
            <Label
              x={WIDTH - 10}
              y={cy - 8}
              anchor="end"
              size={11}
              tone={latencyTone(frame, BASELINE_MS)}
              mono
            >
              {copy.p90(frame.latencyP90)}
            </Label>
            <Label x={WIDTH - 10} y={cy + 8} anchor="end" size={10} mono>
              {copy.done(Math.round(frame.doneRps))}
            </Label>

            <Label x={limitBox.x} y={limitBox.y - 8} anchor="start" size={9}>
              {copy.limitChart}
            </Label>
            <Label x={latencyBox.x} y={latencyBox.y - 8} anchor="start" size={9}>
              {latencyTitle}
            </Label>
            {[limitBox, latencyBox].map((box) => (
              <rect
                key={box.x}
                x={box.x}
                y={box.y}
                width={box.w}
                height={box.h}
                fill="none"
                stroke={GRID}
                strokeWidth={0.8}
              />
            ))}
            {refLines.map((ref) => {
              const y = chartY(latencyBox, ref.ms, scene.latencyMax);
              return (
                <line
                  key={ref.ms}
                  x1={latencyBox.x}
                  x2={latencyBox.x + latencyBox.w}
                  y1={y}
                  y2={y}
                  stroke={ref.tone === "block" ? toneColor("block") : MUTED}
                  strokeWidth={0.8}
                  strokeDasharray="3 2"
                />
              );
            })}
            <path
              d={chartPath(run, now, scene.runMs, limitBox, scene.limitMax, (f) => f.limit)}
              fill="none"
              stroke={INK}
              strokeWidth={1.4}
            />
            <path
              d={chartPath(
                run,
                now,
                scene.runMs,
                latencyBox,
                scene.latencyMax,
                (f) => f.latencyP90,
              )}
              fill="none"
              stroke={INK}
              strokeWidth={1.4}
            />
          </g>
        );
      })}

      {ended ? (
        <Label x={WIDTH - 10} y={height - 12} anchor="end" size={11} weight={700} tone="on">
          {outcome(copy, scene, runs)}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={height - 12} anchor="end" size={11} tone="on">
          {caption(copy, runs[0]!, now)}
        </Label>
      )}
    </Diagram>
  );
}
