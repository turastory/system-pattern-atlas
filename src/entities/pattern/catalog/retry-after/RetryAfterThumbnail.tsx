import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/retry-after/copy";
import { run, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/retry-after/simulation";
import { clientRow, clientTally } from "@/entities/pattern/catalog/retry-after/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK } from "@/shared/sim/palette";
import { TimeBand } from "@/shared/sim/steps";
import { TimeRow, timeX, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCALE: TimeScale = { x: 8, w: 160, maxMs: THUMBNAIL_SCENARIO.runMs };
const ROWS = [42, 84] as const;

/**
 * The card loop: the thumbnail scenario from simulation.ts. Both clients meet a limit that resets
 * at 3 s (amber band). The top one guesses with exponential back-off and piles up 429s; the
 * bottom one got Retry-After: 3, waits once and gets through first.
 */
export function RetryAfterThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const [results] = useState(() => THUMBNAIL_SCENARIO.runs.map((params) => run(params)));
  const now = Math.min(time, THUMBNAIL_SCENARIO.runMs);
  const cursor = timeX(SCALE, now);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {results.map((result, index) => {
            const client = result.clients[0];
            const cy = ROWS[index] ?? 0;
            if (!client) return null;
            const row = clientRow(client, now);
            const tally = clientTally(client, now);
            const kind = THUMBNAIL_SCENARIO.runs[index]?.hint === "none" ? "none" : "same";
            return (
              <g key={index}>
                <TimeBand
                  scale={SCALE}
                  from={0}
                  to={THUMBNAIL_SCENARIO.runs[0].openAtMs}
                  y1={cy - 7}
                  y2={cy + 7}
                  tone="block"
                  opacity={0.08}
                />
                <path d={`M${cursor} ${cy - 7}V${cy + 7}`} stroke={INK} strokeWidth={0.8} />
                <Label x={SCALE.x} y={cy - 15} anchor="start" size={8} tone="on">
                  {copy.short[kind]}
                </Label>
                <Label
                  x={SCALE.x + SCALE.w}
                  y={cy - 15}
                  anchor="end"
                  size={8}
                  mono
                  tone={tally.okAt === undefined ? "block" : "on"}
                >
                  {tally.okAt === undefined ? `429 x${tally.rejected}` : "200"}
                </Label>
                <TimeRow scale={SCALE} y={cy} h={7} spans={row.spans} marks={row.marks} />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
