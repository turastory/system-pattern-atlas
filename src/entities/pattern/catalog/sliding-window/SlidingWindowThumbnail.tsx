import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/sliding-window/copy";
import {
  THUMBNAIL_SCENARIO,
  type Algorithm,
} from "@/entities/pattern/catalog/sliding-window/simulation";
import { countText, full, Replay } from "@/entities/pattern/catalog/sliding-window/stage";
import { WindowRow } from "@/entities/pattern/catalog/sliding-window/WindowRow";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK } from "@/shared/sim/palette";
import { timeX, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROWS: readonly { algorithm: Algorithm; cy: number }[] = [
  { algorithm: "fixed", cy: 38 },
  { algorithm: "log", cy: 84 },
];
const HALF = 13;
const SCALE: TimeScale = { x: 8, w: 160, maxMs: THUMBNAIL_SCENARIO.runMs };

/**
 * The card loop: the thumbnail scenario from simulation.ts replayed through the same model. The
 * fixed window (top) and the sliding window log (bottom) on one time axis, each with the span it
 * counts shaded and its count. The burst across the 2 s boundary passes almost whole through the
 * fixed window, while the log's last second never holds more than 10.
 */
export function SlidingWindowThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const [replay] = useState(() => new Replay(THUMBNAIL_SCENARIO.base, THUMBNAIL_SCENARIO.runMs));
  const sim = replay.at(time);
  const cursor = timeX(SCALE, sim.now);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROWS.map((row) => (
            <g key={row.algorithm}>
              <Label x={SCALE.x} y={row.cy - HALF - 9} anchor="start" size={8} tone="on">
                {copy.short[row.algorithm]}
              </Label>
              <Label
                x={SCALE.x + SCALE.w}
                y={row.cy - HALF - 9}
                anchor="end"
                size={8}
                mono
                tone={full(sim, row.algorithm) ? "block" : "idle"}
              >
                {countText(sim, row.algorithm)}
              </Label>
              <WindowRow
                sim={sim}
                algorithm={row.algorithm}
                scale={SCALE}
                cy={row.cy}
                half={HALF}
                r={1.6}
              />
              <path
                d={`M${cursor} ${row.cy - HALF - 2}V${row.cy + HALF + 2}`}
                stroke={INK}
                strokeWidth={0.8}
              />
            </g>
          ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
