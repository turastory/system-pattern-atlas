import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/rate-limiting/copy";
import {
  boundaryAges,
  decisions,
  gateTone,
  limiterLevel,
  recentCounts,
  SPAN_MS,
} from "@/entities/pattern/catalog/rate-limiting/stage";
import {
  BURST,
  clientRate,
  SceneReplay,
  type RateScene,
} from "@/entities/pattern/catalog/rate-limiting/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LevelCells } from "@/shared/sim/level";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const FIRST_ROW = 54;
const ROW_GAP = 78;
const CLIENT = { x: 34, w: 54, h: 42 } as const;
const GATE = { x: 124, w: 76, h: 34 } as const;
const TRACK_X = GATE.x + GATE.w / 2 + 6;
const TRACK_W = WIDTH - 10 - TRACK_X;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];

/** What the client is doing now. */
function caption(copy: Copy, scene: RateScene, ms: number): string {
  const rps = clientRate(scene, ms);
  if (scene.runs.length > 1) return copy.story.split(rps, scene.runs.length);
  if (ms >= BURST.fromMs && ms < BURST.toMs) return copy.story.burst(rps);
  const limit = scene.runs[0]?.window.limit ?? 0;
  return rps > limit ? copy.story.over(rps) : copy.story.under(rps);
}

/**
 * One fixed run of the rate limiting model, looping like a card thumbnail with no controls: the
 * client on the left, one row per limiter with its tokens or counted requests, and the last 3 s
 * of its decisions moving right (passed on top, 429 in amber below, dashed 1 s window
 * boundaries). The caption names what the client sends; the ending gives each row's share of
 * the burst, or what passed in the last second.
 */
export function RateLimitingScene({ scene }: { readonly scene: RateScene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const [replay] = useState(() => new SceneReplay(scene));
  replay.at(time);
  const ended = time >= scene.runMs;
  const now = replay.sims[0]?.now ?? 0;
  const rows = scene.rows.map((row, index) => ({ ...row, cy: FIRST_ROW + index * ROW_GAP }));
  const lastCy = rows.at(-1)?.cy ?? FIRST_ROW;
  const clientY = (FIRST_ROW + lastCy) / 2;
  const height = lastCy + 70;
  const multi = scene.runs.length > 1;

  const outcome =
    scene.outcome === "burst"
      ? copy.story.burstOutcome(
          scene.rows
            .map((row, index) => {
              const tally = replay.burst[index];
              return copy.story.tally(
                copy.story.short[row.algorithm],
                tally?.allowed ?? 0,
                tally?.sent ?? 0,
              );
            })
            .join(", "),
        )
      : (() => {
          const { allowed, rejected } = replay.lastSecond();
          return copy.story.lastSecond(allowed, rejected);
        })();

  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {rows.map((row) => {
        const entry: Point[] = [
          [CLIENT.x + CLIENT.w / 2 + 2, clientY],
          [GATE.x - GATE.w / 2 - 3, row.cy],
        ];
        return (
          <Lane
            key={`lane-${row.cy}`}
            points={entry}
            tone={clientRate(scene, now) > 0 ? "on" : "idle"}
            weight={1.2}
          />
        );
      })}
      <Node
        x={CLIENT.x}
        y={clientY}
        w={CLIENT.w}
        h={CLIENT.h}
        radius={8}
        role="client"
        glyph="client"
        glyphScale={0.75}
        label={copy.client}
        fontSize={10}
      />
      <Label x={CLIENT.x} y={clientY + CLIENT.h / 2 + 12} size={11} mono>
        {copy.perSecond(clientRate(scene, now))}
      </Label>

      {rows.map((row) => {
        const sim = replay.sims[row.run];
        if (!sim) return null;
        const level = limiterLevel(sim, row.algorithm);
        const tone = gateTone(sim, row.algorithm);
        const pass: Point[] = [
          [TRACK_X, row.cy - 6],
          [TRACK_X + TRACK_W, row.cy - 6],
        ];
        const reject: Point[] = [
          [TRACK_X, row.cy + 7],
          [TRACK_X + TRACK_W, row.cy + 7],
        ];
        const name = copy.algorithms[row.algorithm];
        return (
          <g key={`row-${row.cy}`}>
            <Label
              x={GATE.x - GATE.w / 2}
              y={row.cy - GATE.h / 2 - 10}
              anchor="start"
              size={11}
              tone="on"
              weight={600}
            >
              {copy.story.row(multi ? row.run + 1 : null, name)}
            </Label>
            <Label x={TRACK_X + TRACK_W} y={row.cy - GATE.h / 2 - 10} anchor="end" size={10} mono>
              {copy.story.passedLastSecond(recentCounts(sim, row.algorithm).allowed)}
            </Label>
            {row.algorithm !== "token-bucket"
              ? boundaryAges(sim.now, sim.params.window.windowMs).map((age) => {
                  const x = TRACK_X + (age / SPAN_MS) * TRACK_W;
                  return (
                    <path
                      key={sim.now - age}
                      d={`M${x} ${row.cy - 14}V${row.cy + 15}`}
                      stroke={WIRE}
                      strokeWidth={0.8}
                      strokeDasharray="2 2"
                    />
                  );
                })
              : null}
            <Lane points={pass} tone="idle" weight={0.8} arrow={false} />
            <Node
              x={GATE.x}
              y={row.cy}
              w={GATE.w}
              h={GATE.h}
              radius={6}
              role="gate"
              {...(tone ? { tone } : {})}
            />
            <LevelCells
              x={GATE.x - GATE.w / 2 + 6}
              y={row.cy - 11}
              w={GATE.w - 12}
              h={9}
              slots={level.slots}
              parts={level.parts}
              gap={1.5}
              {...(level.full ? { tone: "block" as const } : {})}
            />
            <Label x={GATE.x} y={row.cy + 8} size={10} mono tone={level.full ? "block" : "idle"}>
              {`${row.algorithm === "token-bucket" ? copy.tokens : copy.counted} ${level.value}`}
            </Label>
            {decisions(sim, row.algorithm).map((d) =>
              d.allowed ? (
                <Packet key={d.id} points={pass} t={d.age / SPAN_MS} r={2.6} />
              ) : (
                <Packet key={d.id} points={reject} t={d.age / SPAN_MS} r={2.6} tone="block" />
              ),
            )}
          </g>
        );
      })}

      <Label x={TRACK_X} y={lastCy + 26} anchor="start" size={10}>
        {copy.story.now}
      </Label>
      <Label x={TRACK_X + TRACK_W} y={lastCy + 26} anchor="end" size={10}>
        {copy.story.ago}
      </Label>

      {ended ? (
        <Label x={WIDTH - 10} y={height - 14} anchor="end" size={12} weight={700} tone="on">
          {outcome}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={height - 14} anchor="end" size={11} tone="on">
          {caption(copy, scene, now)}
        </Label>
      )}
    </Diagram>
  );
}
