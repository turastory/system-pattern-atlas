import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/sliding-window/copy";
import { BURST, EDGE, rateAt } from "@/entities/pattern/catalog/sliding-window/simulation";
import { countText, full, Replay } from "@/entities/pattern/catalog/sliding-window/stage";
import type { SlidingScene } from "@/entities/pattern/catalog/sliding-window/story";
import { WindowRow } from "@/entities/pattern/catalog/sliding-window/WindowRow";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK } from "@/shared/sim/palette";
import { TimeAxis, timeX, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const FIRST_ROW = 42;
const ROW_GAP = 60;
const HALF = 14;
const SCALE_X = 14;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];

/** What the client is sending now. */
function caption(copy: Copy, scene: SlidingScene, ms: number): string {
  const rps = rateAt(scene.params.schedule, ms);
  if (rps === 0) return copy.rate.idle;
  if (scene.kind === "burst" && ms >= BURST.fromMs && ms < BURST.toMs) return copy.rate.burst(rps);
  if (scene.kind === "edge" && ms >= EDGE.fromMs && ms < EDGE.toMs) return copy.rate.edge(rps);
  return rps > scene.params.window.limit ? copy.rate.over(rps) : copy.rate.under(rps);
}

/**
 * One fixed run of the sliding window model, looping like a card thumbnail with no controls: a
 * row per limiter on a shared time axis, the span it counts now shaded, its count against the
 * limit, and every request as a dot (passed on top, 429 in amber below). The caption names what
 * the client sends; the ending gives each row's most passed within any 1 s.
 */
export function SlidingWindowScene({ scene }: { readonly scene: SlidingScene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const [replay] = useState(() => new Replay(scene.params, scene.runMs));
  const sim = replay.at(time);
  const ended = time >= scene.runMs;
  const scale: TimeScale = { x: SCALE_X, w: WIDTH - 2 * SCALE_X, maxMs: scene.runMs };
  const rows = scene.rows.map((algorithm, index) => ({
    algorithm,
    cy: FIRST_ROW + index * ROW_GAP,
  }));
  const lastCy = rows.at(-1)?.cy ?? FIRST_ROW;
  const height = lastCy + 70;
  const cursor = timeX(scale, sim.now);
  const ticks = [0, 1000, 2000, 3000].filter((t) => t <= scene.runMs);

  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {rows.map((row) => (
        <g key={row.algorithm}>
          <Label x={SCALE_X} y={row.cy - HALF - 10} anchor="start" size={11} tone="on" weight={600}>
            {copy.algorithms[row.algorithm]}
          </Label>
          <Label
            x={WIDTH - SCALE_X}
            y={row.cy - HALF - 10}
            anchor="end"
            size={10}
            mono
            tone={full(sim, row.algorithm) ? "block" : "idle"}
          >
            {copy.counted(countText(sim, row.algorithm))}
          </Label>
          <WindowRow
            sim={sim}
            algorithm={row.algorithm}
            scale={scale}
            cy={row.cy}
            half={HALF}
            r={2.4}
          />
        </g>
      ))}
      {ended
        ? null
        : rows.map((row) => (
            <path
              key={row.algorithm}
              d={`M${cursor} ${row.cy - HALF - 3}V${row.cy + HALF + 3}`}
              stroke={INK}
              strokeWidth={1}
            />
          ))}
      <TimeAxis scale={scale} y={lastCy + HALF + 8} ticks={ticks} size={10} />
      {ended ? (
        <Label x={WIDTH - SCALE_X} y={height - 11} anchor="end" size={12} weight={700} tone="on">
          {copy.peak(scene.rows.map((a) => copy.part(copy.short[a], sim.peak(a))).join(", "))}
        </Label>
      ) : (
        <Label x={WIDTH - SCALE_X} y={height - 11} anchor="end" size={11} tone="on">
          {caption(copy, scene, sim.now)}
        </Label>
      )}
    </Diagram>
  );
}
