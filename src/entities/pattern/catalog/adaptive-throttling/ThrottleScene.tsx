import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/adaptive-throttling/copy";
import {
  caption,
  chartPath,
  dots,
  outcome,
  type ChartBox,
} from "@/entities/pattern/catalog/adaptive-throttling/stage";
import {
  sceneRuns,
  type ThrottleScene as Scene,
} from "@/entities/pattern/catalog/adaptive-throttling/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { GRID, INK, MUTED, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const ROW_H = 136;
const CLIENT = { x: 36, w: 44, h: 32 } as const;
const BACKEND = { x: 214, w: 52, h: 32 } as const;
const OUT_X = 300;
const ACCEPT_BOX = { x: 10, w: 156, h: 30 } as const;
const REJECT_BOX = { x: 186, w: 156, h: 30 } as const;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/**
 * One fixed run per row of the throttling model, looping like a card thumbnail with no
 * controls: the client with its current reject probability, the requests it drops (amber,
 * falling from the client), the backend with the requests it rejects (amber, falling from it)
 * and accepts (ink, going on), and the backend's accepts and rejections per second drawn up to
 * now (dashed: what the backend can process). The caption names the load and capacity; the
 * ending gives each row's rates or how fast it recovered.
 */
export function ThrottleScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const [runs] = useState(() => sceneRuns(scene));
  const now = Math.min(time, scene.runMs);
  const ended = time >= scene.runMs;
  const height = scene.rows.length * ROW_H + 24;

  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {scene.rows.map((row, index) => {
        const run = runs[index];
        if (!run) return null;
        const top = index * ROW_H;
        const cy = top + 44;
        const frame = run.at(now);
        const throttled = run.params.throttle !== undefined;
        const dropping = frame.localRejectRps > 0;
        const rejecting = frame.backendRejectRps > 0;
        const clientRight = CLIENT.x + CLIENT.w / 2 + 2;
        const backendLeft = BACKEND.x - BACKEND.w / 2 - 3;
        const drop: Point[] = [
          [CLIENT.x, cy + CLIENT.h / 2 + 1],
          [CLIENT.x, cy + 34],
        ];
        const accepted: Point[] = [
          [clientRight, cy],
          [BACKEND.x, cy],
          [OUT_X, cy],
        ];
        const rejected: Point[] = [
          [clientRight, cy],
          [BACKEND.x, cy],
          [BACKEND.x, cy + 34],
        ];
        const acceptBox: ChartBox = { ...ACCEPT_BOX, y: top + 96 };
        const rejectBox: ChartBox = { ...REJECT_BOX, y: top + 96 };
        const capacityPath = chartPath(
          run,
          scene.runMs,
          scene.runMs,
          acceptBox,
          scene.rateMax,
          (f) => run.params.backend.filter((b) => b.fromMs <= f.t).at(-1)?.capacity ?? 0,
        );
        return (
          <g key={row.label}>
            <Label x={10} y={top + 12} anchor="start" size={11} tone="on" weight={600}>
              {copy.rows[row.label]}
            </Label>
            <Lane
              points={[
                [clientRight, cy],
                [backendLeft, cy],
              ]}
              tone="on"
              weight={1.4}
            />
            <Lane
              points={[
                [BACKEND.x + BACKEND.w / 2 + 2, cy],
                [OUT_X, cy],
              ]}
              tone="on"
              weight={1.4}
            />
            {throttled ? (
              <Lane points={drop} tone={dropping ? "block" : "idle"} weight={dropping ? 1.8 : 1} />
            ) : null}
            <Lane
              points={[
                [BACKEND.x, cy + BACKEND.h / 2 + 1],
                [BACKEND.x, cy + 34],
              ]}
              tone={rejecting ? "block" : "idle"}
              weight={rejecting ? 1.8 : 1}
            />
            {dots(run, now).map((d) =>
              d.fate === "local" ? (
                <Packet key={d.id} points={drop} t={d.t} r={2.4} tone="block" />
              ) : d.fate === "accepted" ? (
                <Packet key={d.id} points={accepted} t={d.t} r={2.4} />
              ) : (
                <Packet key={d.id} points={rejected} t={d.t} r={2.4} tone="block" />
              ),
            )}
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
            <Node
              x={BACKEND.x}
              y={cy}
              w={BACKEND.w}
              h={BACKEND.h}
              radius={7}
              role="service"
              glyph="service"
              glyphScale={0.7}
              {...(rejecting ? { tone: "block" as const } : {})}
            />
            {throttled ? (
              <>
                <Label
                  x={clientRight + 6}
                  y={cy - 11}
                  anchor="start"
                  size={11}
                  tone={dropping ? "block" : "on"}
                  weight={600}
                  mono
                >
                  {copy.p(frame.p)}
                </Label>
                <Label
                  x={CLIENT.x + 6}
                  y={cy + 26}
                  anchor="start"
                  size={10}
                  tone={dropping ? "block" : "idle"}
                  mono
                >
                  {copy.dropped(Math.round(frame.localRejectRps))}
                </Label>
              </>
            ) : null}
            <Label
              x={BACKEND.x + 6}
              y={cy + 26}
              anchor="start"
              size={10}
              tone={rejecting ? "block" : "idle"}
              mono
            >
              {copy.rejected(Math.round(frame.backendRejectRps))}
            </Label>
            <Label x={WIDTH - 10} y={cy - 11} anchor="end" size={11} tone="on" mono>
              {copy.accepted(Math.round(frame.acceptRps))}
            </Label>

            <Label x={acceptBox.x} y={acceptBox.y - 8} anchor="start" size={9}>
              {copy.acceptChart}
            </Label>
            <Label x={rejectBox.x} y={rejectBox.y - 8} anchor="start" size={9}>
              {copy.rejectChart}
            </Label>
            {[acceptBox, rejectBox].map((box) => (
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
            <path
              d={capacityPath}
              fill="none"
              stroke={MUTED}
              strokeWidth={0.8}
              strokeDasharray="3 2"
            />
            <path
              d={chartPath(run, now, scene.runMs, acceptBox, scene.rateMax, (f) => f.acceptRps)}
              fill="none"
              stroke={INK}
              strokeWidth={1.4}
            />
            <path
              d={chartPath(
                run,
                now,
                scene.runMs,
                rejectBox,
                scene.rateMax,
                (f) => f.backendRejectRps,
              )}
              fill="none"
              stroke={toneColor("block")}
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
