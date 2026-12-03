import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/leaky-bucket/copy";
import {
  LeakyBucketRun,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/leaky-bucket/simulation";
import { level, marks, SPAN_MS } from "@/entities/pattern/catalog/leaky-bucket/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LevelCells } from "@/shared/sim/level";
import { INK } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const CY = 56;
const GATE = { x: 52, w: 44, h: 30 } as const;
const TRACK_X = 80;
const TRACK_W = 90;

/**
 * The card loop: the thumbnail scenario from simulation.ts through the same model. Requests
 * waiting in the bucket queue up on its left and fill its cells; the last 3 s move right, sent on
 * top and dropped in amber below. A burst of 10 comes in at once, and the bucket lets 6 out one
 * every 200 ms while 4 overflow.
 */
export function LeakyBucketThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const [run] = useState(() => new LeakyBucketRun(THUMBNAIL_SCENARIO.base));
  const shown = level(run, time);
  const pass: Point[] = [
    [TRACK_X, CY - 5],
    [TRACK_X + TRACK_W, CY - 5],
  ];
  const reject: Point[] = [
    [TRACK_X, CY + 8],
    [TRACK_X + TRACK_W, CY + 8],
  ];

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane points={pass} tone="idle" weight={0.8} arrow={false} />
          <Node
            x={GATE.x}
            y={CY}
            w={GATE.w}
            h={GATE.h}
            radius={5}
            role="queue"
            {...(shown.full ? { tone: "block" as const } : {})}
          />
          <LevelCells
            x={GATE.x - GATE.w / 2 + 5}
            y={CY - 4.5}
            w={GATE.w - 10}
            h={9}
            slots={shown.slots}
            parts={[{ value: shown.value, tone: "on" }]}
            gap={1}
            {...(shown.full ? { tone: "block" as const } : {})}
          />
          {run.waiting(time).map((a, i) => (
            <circle key={a.id} cx={GATE.x - GATE.w / 2 - 6 - i * 5} cy={CY} r={2} fill={INK} />
          ))}
          {marks(run, time).map((m) =>
            m.allowed ? (
              <Packet key={m.id} points={pass} t={m.age / SPAN_MS} r={2} />
            ) : (
              <Packet key={m.id} points={reject} t={m.age / SPAN_MS} r={2} tone="block" />
            ),
          )}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
