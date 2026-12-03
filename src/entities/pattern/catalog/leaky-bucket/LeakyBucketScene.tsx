import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/leaky-bucket/copy";
import { caption, level, marks, SPAN_MS } from "@/entities/pattern/catalog/leaky-bucket/stage";
import {
  sameDecisions,
  sceneRuns,
  type LeakyScene,
} from "@/entities/pattern/catalog/leaky-bucket/story";
import { sendRateAt } from "@/entities/pattern/catalog/token-bucket/simulation";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LevelCells } from "@/shared/sim/level";
import { INK } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const FIRST_ROW = 54;
const ROW_GAP = 88;
const CLIENT = { x: 32, w: 52, h: 42 } as const;
const GATE = { x: 146, w: 76, h: 34 } as const;
const TRACK_X = GATE.x + GATE.w / 2 + 6;
const TRACK_W = WIDTH - 10 - TRACK_X;
const QUEUE_GAP = 6;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/**
 * One fixed run of the leaky bucket model, looping like a card thumbnail with no controls: the
 * client on the left, one row per limiter with its level as cells (requests waiting in a queue,
 * a meter's counter, GCRA's TAT ahead of now, tokens, nginx's excess), requests it delays queued
 * in front of it, and the last 3 s moving right (sent on top, rejected in amber below). Under
 * each row: requests sent so far, then what it took of the burst and the longest wait. The ending says
 * whether every row took the same requests.
 */
export function LeakyBucketScene({ scene }: { readonly scene: LeakyScene }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(scene.runMs + HOLD_MS, scene.runMs);
  const [runs] = useState(() => sceneRuns(scene));
  const now = Math.min(time, scene.runMs);
  const ended = time >= scene.runMs;
  const rows = scene.rows.map((row, index) => ({ ...row, cy: FIRST_ROW + index * ROW_GAP }));
  const lastCy = rows.at(-1)?.cy ?? FIRST_ROW;
  const clientY = (FIRST_ROW + lastCy) / 2;
  const height = lastCy + 84;
  const sending = sendRateAt(scene.schedule, now) > 0;
  const ending = runs.length > 1 ? (sameDecisions(runs) ? copy.same : copy.differ) : "";

  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {rows.map((row) => (
        <Lane
          key={`lane-${row.cy}`}
          points={[
            [CLIENT.x + CLIENT.w / 2 + 2, clientY],
            [GATE.x - GATE.w / 2 - 3, row.cy],
          ]}
          tone={sending ? "on" : "idle"}
          weight={1.2}
        />
      ))}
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

      {rows.map((row, index) => {
        const run = runs[index];
        if (!run) return null;
        const { algorithm } = row.params;
        const shown = level(run, now);
        const waiting = run.waiting(now);
        const pass: Point[] = [
          [TRACK_X, row.cy - 6],
          [TRACK_X + TRACK_W, row.cy - 6],
        ];
        const reject: Point[] = [
          [TRACK_X, row.cy + 7],
          [TRACK_X + TRACK_W, row.cy + 7],
        ];
        const burst = scene.schedule.bursts[0];
        const { sent, allowed } = burst
          ? run.tally(burst.atMs, burst.atMs + burst.count * burst.gapMs)
          : run.tally(0, Infinity);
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
              {copy.rows[row.label]}
            </Label>
            <Label x={TRACK_X + TRACK_W} y={row.cy + GATE.h / 2 + 12} anchor="end" size={10} mono>
              {ended
                ? copy.result(allowed, sent, run.maxWait())
                : copy.progress(run.startedBy(now).length, run.arrived(now).length)}
            </Label>
            <Lane points={pass} tone="idle" weight={0.8} arrow={false} />
            <Node
              x={GATE.x}
              y={row.cy}
              w={GATE.w}
              h={GATE.h}
              radius={6}
              role={algorithm === "queue" ? "queue" : "gate"}
              {...(shown.full ? { tone: "block" as const } : {})}
            />
            <LevelCells
              x={GATE.x - GATE.w / 2 + 6}
              y={row.cy - 11}
              w={GATE.w - 12}
              h={9}
              slots={shown.slots}
              parts={[{ value: shown.value, tone: "on" }]}
              gap={1.5}
              {...(shown.full ? { tone: "block" as const } : {})}
            />
            <Label x={GATE.x} y={row.cy + 8} size={10} mono tone={shown.full ? "block" : "idle"}>
              {copy.level[algorithm](shown.value, 1000 / row.params.rate)}
            </Label>
            {waiting.map((a, i) => (
              <circle
                key={a.id}
                cx={GATE.x - GATE.w / 2 - 7 - i * QUEUE_GAP}
                cy={row.cy}
                r={2.6}
                fill={INK}
              />
            ))}
            {marks(run, now).map((m) =>
              m.allowed ? (
                <Packet key={m.id} points={pass} t={m.age / SPAN_MS} r={2.6} />
              ) : (
                <Packet key={m.id} points={reject} t={m.age / SPAN_MS} r={2.6} tone="block" />
              ),
            )}
          </g>
        );
      })}

      <Label x={TRACK_X} y={lastCy + 46} anchor="start" size={10}>
        {copy.now}
      </Label>
      <Label x={TRACK_X + TRACK_W} y={lastCy + 46} anchor="end" size={10}>
        {copy.ago}
      </Label>

      <Label
        x={WIDTH - 10}
        y={height - 12}
        anchor="end"
        size={ended ? 12 : 11}
        weight={ended ? 700 : 400}
        tone="on"
      >
        {ended ? ending : caption(copy, scene.schedule, now)}
      </Label>
    </Diagram>
  );
}
