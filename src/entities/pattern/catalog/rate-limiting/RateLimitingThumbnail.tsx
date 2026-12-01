import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/rate-limiting/copy";
import {
  ALGORITHMS,
  THUMBNAIL_SCENARIO,
  type Algorithm,
} from "@/entities/pattern/catalog/rate-limiting/simulation";
import {
  boundaryAges,
  decisions,
  gateTone,
  limiterLevel,
  SPAN_MS,
  ThumbnailReplay,
} from "@/entities/pattern/catalog/rate-limiting/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LevelCells } from "@/shared/sim/level";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROWS: Record<Algorithm, number> = {
  "token-bucket": 22,
  "fixed-window": 57,
  "sliding-window": 92,
};
const GATE_X = 30;
const GATE_W = 48;
const TRACK_X = 62;
const TRACK_W = 108;

/**
 * The card loop: the thumbnail scenario from simulation.ts replayed through the same model.
 * Each row is one limiter (token bucket, fixed window, sliding window counter): its level of
 * tokens or counted requests, then the last 3 s of decisions moving right, passed on top and
 * 429 in amber below. The burst across the 2 s boundary passes almost whole through the fixed
 * window, and under the 20/s flood the token bucket spaces requests evenly.
 */
export function RateLimitingThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  // One replay per card; it only moves forward, so a frame costs a few ticks.
  const [replay] = useState(() => new ThumbnailReplay());
  const sim = replay.at(time);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ALGORITHMS.map((algorithm) => {
            const cy = ROWS[algorithm];
            const level = limiterLevel(sim, algorithm);
            const tone = gateTone(sim, algorithm);
            const pass: Point[] = [
              [TRACK_X, cy - 3],
              [TRACK_X + TRACK_W, cy - 3],
            ];
            const reject: Point[] = [
              [TRACK_X, cy + 6],
              [TRACK_X + TRACK_W, cy + 6],
            ];
            return (
              <g key={algorithm}>
                {algorithm !== "token-bucket"
                  ? boundaryAges(sim.now, sim.params.window.windowMs).map((age) => {
                      const x = TRACK_X + (age / SPAN_MS) * TRACK_W;
                      return (
                        <path
                          key={sim.now - age}
                          d={`M${x} ${cy - 10}V${cy + 12}`}
                          stroke={WIRE}
                          strokeWidth={0.8}
                          strokeDasharray="2 2"
                        />
                      );
                    })
                  : null}
                <Lane points={pass} tone="idle" weight={0.8} arrow={false} />
                <Node
                  x={GATE_X}
                  y={cy}
                  w={GATE_W}
                  h={20}
                  radius={4}
                  role="gate"
                  {...(tone ? { tone } : {})}
                />
                <LevelCells
                  x={GATE_X - GATE_W / 2 + 4}
                  y={cy - 3.5}
                  w={GATE_W - 8}
                  h={7}
                  slots={level.slots}
                  parts={level.parts}
                  gap={1}
                  {...(level.full ? { tone: "block" as const } : {})}
                />
                {decisions(sim, algorithm).map((d) =>
                  d.allowed ? (
                    <Packet key={d.id} points={pass} t={d.age / SPAN_MS} r={1.7} />
                  ) : (
                    <Packet key={d.id} points={reject} t={d.age / SPAN_MS} r={1.7} tone="block" />
                  ),
                )}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
