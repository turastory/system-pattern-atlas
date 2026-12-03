import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/adaptive-concurrency-limit/copy";
import {
  ConcurrencyRun,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/adaptive-concurrency-limit/simulation";
import {
  chartPath,
  workerPermits,
} from "@/entities/pattern/catalog/adaptive-concurrency-limit/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import { GRID, INK } from "@/shared/sim/palette";
import { PermitPool } from "@/shared/sim/permits";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const CY = 38;
const GATE = { x: 36, w: 50, h: 28 } as const;
const POOL = { x: 82, w: 84, h: 36 } as const;
const STRIP = { x: 10, y: 74, w: 156, h: 28 } as const;
const LIMIT_MAX = 50;

/**
 * The card loop: the thumbnail scenario from simulation.ts through the same model. The limiter
 * with its limit, the workers (busy ones filled), and the limit drawn up to now. Half the
 * workers go away at 2 s; the pool shrinks and the limit falls from about 40 to about 20.
 */
export function AdaptiveConcurrencyLimitThumbnail() {
  const copy = COPY[useLocale()];
  const { base, periodMs, stillAtMs } = THUMBNAIL_SCENARIO;
  const time = useLoopTime(periodMs, stillAtMs);
  const [run] = useState(() => new ConcurrencyRun(base));
  const now = Math.min(time, base.runMs);
  const frame = run.at(now);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane
            points={[
              [GATE.x + GATE.w / 2 + 2, CY],
              [POOL.x - 3, CY],
            ]}
            tone="on"
            weight={1.2}
          />
          <Node x={GATE.x} y={CY} w={GATE.w} h={GATE.h} radius={5} role="gate" />
          <Label x={GATE.x} y={CY} size={14} tone="on" weight={600} mono>
            {frame.limit}
          </Label>
          <PermitPool
            x={POOL.x}
            y={CY - POOL.h / 2}
            w={POOL.w}
            h={POOL.h}
            size={frame.workers}
            rows={4}
            pad={3}
            gap={1.5}
            permits={workerPermits(frame)}
          />
          <rect
            x={STRIP.x}
            y={STRIP.y}
            width={STRIP.w}
            height={STRIP.h}
            fill="none"
            stroke={GRID}
            strokeWidth={0.8}
          />
          <path
            d={chartPath(run, now, base.runMs, STRIP, LIMIT_MAX, (f) => f.limit)}
            fill="none"
            stroke={INK}
            strokeWidth={1.4}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
