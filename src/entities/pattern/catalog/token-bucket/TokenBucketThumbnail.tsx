import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/token-bucket/copy";
import {
  THUMBNAIL_SCENARIO,
  TokenBucketRun,
} from "@/entities/pattern/catalog/token-bucket/simulation";
import { empty, marks, shownTokens, SPAN_MS } from "@/entities/pattern/catalog/token-bucket/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LevelCells } from "@/shared/sim/level";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const CY = 56;
const GATE = { x: 38, w: 64, h: 30 } as const;
const TRACK_X = 76;
const TRACK_W = 94;

/**
 * The card loop: the thumbnail scenario from simulation.ts through the same model. The bucket's
 * ten tokens as cells, then the last 3 s of decisions moving right, passed on top and 429 in
 * amber below. The burst at 1.6 s empties the bucket and five requests are rejected; under
 * 8/s one request passes every 200 ms as tokens come back.
 */
export function TokenBucketThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const [run] = useState(() => new TokenBucketRun(THUMBNAIL_SCENARIO.base));
  const isEmpty = empty(run, time);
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
            role="gate"
            {...(isEmpty ? { tone: "block" as const } : {})}
          />
          <LevelCells
            x={GATE.x - GATE.w / 2 + 5}
            y={CY - 4.5}
            w={GATE.w - 10}
            h={9}
            slots={THUMBNAIL_SCENARIO.base.bucket.burstLimit}
            parts={[{ value: shownTokens(run, time), tone: "on" }]}
            gap={1}
            {...(isEmpty ? { tone: "block" as const } : {})}
          />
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
