import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/fallback/copy";
import type { FallbackSimulation } from "@/entities/pattern/catalog/fallback/simulation";
import {
  callBars,
  stageMarks,
  STATE_TONE,
  TIME_SCALE,
  type Mark,
} from "@/entities/pattern/catalog/fallback/stage";
import {
  SceneReplay,
  type FallbackScene as Scene,
} from "@/entities/pattern/catalog/fallback/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { FAINT, GRID, MUTED, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 250;
const CALLER = { x: 52, y: 70, w: 72, h: 46 } as const;
const PRIMARY = { x: 290, y: 38, w: 92, h: 34 } as const;
const DATABASE = { x: 290, y: 112, w: 92, h: 34 } as const;
const BACKGROUND = { x: 180, y: 146, w: 76, h: 24 } as const;
const LANES: Record<Mark["lane"], readonly Point[]> = {
  primary: [
    [CALLER.x + CALLER.w / 2 + 2, CALLER.y - 8],
    [PRIMARY.x - PRIMARY.w / 2 - 3, PRIMARY.y],
  ],
  database: [
    [CALLER.x + CALLER.w / 2 + 2, CALLER.y + 8],
    [DATABASE.x - DATABASE.w / 2 - 3, DATABASE.y - 6],
  ],
  background: [
    [BACKGROUND.x + BACKGROUND.w / 2 + 2, BACKGROUND.y - 4],
    [DATABASE.x - DATABASE.w / 2 - 3, DATABASE.y + 8],
  ],
};
/** Call bars: one per call on the run's time axis, height by latency up to MAX_MS. */
const STRIP = { x: 22, w: 310, base: 224, h: 40 } as const;
const MAX_MS = 800;
/** How long the finished run stays on screen before the loop starts over, in real ms. */
const HOLD_MS = 1000;

function caption(
  sim: FallbackSimulation,
  words: (typeof COPY)[keyof typeof COPY]["caption"],
): string {
  const { params } = sim;
  const mode = sim.primaryMode();
  if (params.failover) return words.failover;
  if (mode === "healthy") return words.healthy;
  if (params.fallback === "none") return words.passOn;
  if (params.fallback === "database")
    return sim.databaseLoad().overloaded ? words.overloaded : words.database;
  return sim.breaker?.getState() === "OPEN" ? words.openFixed : words.waitThenFixed;
}

/**
 * One fixed run of the fallback model, looping with no controls: the order page calls the
 * shipping service (and, when the scene uses it, the supply database that fulfillment also
 * queries), with the breaker's state over the lane. Under it every call is a bar as tall as its
 * latency, coloured by what the caller got: the real answer (grey), the fixed text (amber), a
 * database answer (blue) or an error (red).
 */
export function FallbackScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const runRealMs = scene.runMs / TIME_SCALE;
  const time = useLoopTime(runRealMs + HOLD_MS, runRealMs);
  const [replay] = useState(() => new SceneReplay(scene));
  replay.at(time * TIME_SCALE);
  const { sim } = replay;
  const { params } = sim;
  const ended = time >= runRealMs;
  const usesDatabase = params.fallback === "database" || params.failover;
  const mode = sim.primaryMode();
  const marks = stageMarks(sim);
  const bars = callBars(sim);
  const load = sim.databaseLoad();
  const backgroundFailed = sim.counts().backgroundFailed;
  const barX = (ms: number) => STRIP.x + (ms / scene.runMs) * STRIP.w;
  const barW = Math.max(2, (STRIP.w * params.intervalMs) / scene.runMs - 4);
  const barH = (ms: number) => Math.max(3, (Math.min(ms, MAX_MS) / MAX_MS) * STRIP.h);
  const laneTone = (lane: Mark["lane"]): Tone => {
    const here = marks.filter((mark) => mark.lane === lane);
    if (here.some((mark) => mark.failed)) return "fail";
    return here.length > 0 ? (lane === "database" ? "probe" : "on") : "idle";
  };
  const state = sim.breaker?.getState();

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Lane points={LANES.primary} tone={laneTone("primary")} weight={1.3} />
      {usesDatabase ? (
        <g>
          <Lane points={LANES.database} tone={laneTone("database")} weight={1.3} />
          <Lane points={LANES.background} tone={laneTone("background")} weight={1.1} />
        </g>
      ) : null}
      <Node
        x={CALLER.x}
        y={CALLER.y}
        w={CALLER.w}
        h={CALLER.h}
        radius={8}
        role="client"
        glyph="client"
        glyphScale={0.8}
        label={copy.caller}
        fontSize={10.5}
      />
      <Node
        x={PRIMARY.x}
        y={PRIMARY.y}
        w={PRIMARY.w}
        h={PRIMARY.h}
        radius={7}
        role="service"
        tone={mode === "healthy" ? undefined : "fail"}
        label={copy.primary}
        fontSize={10.5}
      />
      {mode === "healthy" ? null : (
        <Label x={PRIMARY.x} y={PRIMARY.y + PRIMARY.h / 2 + 10} size={10} tone="fail">
          {mode === "hang" ? copy.hang : copy.error}
        </Label>
      )}
      {state ? (
        <Label x={168} y={24} size={11} weight={700} mono tone={STATE_TONE[state]}>
          {state}
        </Label>
      ) : null}
      {usesDatabase ? (
        <g>
          <Node
            x={DATABASE.x}
            y={DATABASE.y}
            w={DATABASE.w}
            h={DATABASE.h}
            radius={7}
            role="store"
            tone={load.overloaded ? "fail" : undefined}
            label={copy.database}
            fontSize={10.5}
          />
          <Label
            x={DATABASE.x}
            y={DATABASE.y + DATABASE.h / 2 + 10}
            size={9.5}
            mono
            tone={load.overloaded ? "fail" : "idle"}
          >
            {copy.load(load.perSec, params.databaseCapacityPerSec)}
          </Label>
          <Node
            x={BACKGROUND.x}
            y={BACKGROUND.y}
            w={BACKGROUND.w}
            h={BACKGROUND.h}
            radius={6}
            role="worker"
            tone={backgroundFailed > 0 ? "fail" : undefined}
            label={copy.background}
            fontSize={9.5}
          />
          {backgroundFailed > 0 ? (
            <Label
              x={BACKGROUND.x - BACKGROUND.w / 2 - 6}
              y={BACKGROUND.y}
              anchor="end"
              size={9.5}
              mono
              tone="fail"
            >
              {copy.backgroundFailed(backgroundFailed)}
            </Label>
          ) : null}
        </g>
      ) : null}
      {marks
        .filter((mark) => usesDatabase || mark.lane === "primary")
        .map((mark) => (
          <Packet
            key={mark.key}
            points={LANES[mark.lane]}
            t={mark.t}
            tone={mark.tone}
            mark={mark.failed ? "x" : undefined}
            r={mark.lane === "background" ? 3 : 4}
          />
        ))}

      <Label x={STRIP.x} y={STRIP.base - STRIP.h - 10} anchor="start" size={10}>
        {copy.latency}
      </Label>
      <path d={`M${STRIP.x} ${STRIP.base + 0.5}H${STRIP.x + STRIP.w}`} stroke={GRID} />
      {bars.map((bar) => {
        const h = barH(bar.latencyMs);
        return (
          <rect
            key={bar.id}
            x={barX(bar.startAt)}
            y={STRIP.base - h}
            width={barW}
            height={h}
            rx={1}
            fill={!bar.done ? "none" : bar.tone === "on" ? FAINT : toneColor(bar.tone)}
            stroke={bar.done ? "none" : MUTED}
            strokeWidth={1}
          />
        );
      })}

      <Label
        x={WIDTH - 10}
        y={HEIGHT - 10}
        anchor="end"
        size={ended ? 12 : 11}
        weight={ended ? 700 : 400}
        tone="on"
      >
        {ended ? copy.outcome(sim.counts()) : caption(sim, copy.caption)}
      </Label>
    </Diagram>
  );
}
