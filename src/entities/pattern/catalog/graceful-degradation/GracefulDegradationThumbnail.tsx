import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/graceful-degradation/copy";
import {
  PARTS,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/graceful-degradation/simulation";
import {
  faultTone,
  loadingShare,
  pageBlocks,
  RUNS,
  ThumbnailReplay,
} from "@/entities/pattern/catalog/graceful-degradation/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Node } from "@/shared/sim/diagram";
import { PageFrame } from "@/shared/sim/page";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const FRAMES = { off: { x: 8 }, on: { x: 94 } } as const;
const FRAME_W = 74;
const DEP_X = [52, 88, 124] as const;

/**
 * The card loop: the thumbnail scenario from simulation.ts, both runs replayed through the same
 * model. Left, every part is essential: while recommendations is slow each page loads for 2 s
 * and ends in an error. Right, the page answers at once with the fixed recommendations (amber).
 * The three APIs sit under the pages; the slow one turns amber.
 */
export function GracefulDegradationThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  // One replay per card; it only moves forward, so a frame costs a few ticks.
  const [replay] = useState(() => new ThumbnailReplay());
  const runs = replay.at(time);
  const fault = THUMBNAIL_SCENARIO.faultAt(runs.on.now);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {RUNS.map((run) => {
            const sim = runs[run];
            const page = sim.recent.at(-1);
            return (
              <PageFrame
                key={run}
                x={FRAMES[run].x}
                y={6}
                w={FRAME_W}
                h={82}
                blocks={pageBlocks(page)}
                loading={loadingShare(sim, 2000)}
                {...(page?.status === "failed" ? { error: "" } : {})}
              />
            );
          })}
          {PARTS.map((part, index) => {
            const tone = faultTone(fault[part] ?? "ok");
            return (
              <Node
                key={part}
                x={DEP_X[index]!}
                y={101}
                w={26}
                h={12}
                radius={3}
                role="service"
                {...(tone ? { tone } : {})}
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
