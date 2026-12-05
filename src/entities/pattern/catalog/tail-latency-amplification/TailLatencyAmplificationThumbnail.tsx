import { COPY } from "@/entities/pattern/catalog/tail-latency-amplification/copy";
import {
  frameAt,
  isSlowRequest,
  simulate,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/tail-latency-amplification/simulation";
import {
  barTone,
  HOLD_MS,
  leafFill,
  leafPosition,
  leafState,
} from "@/entities/pattern/catalog/tail-latency-amplification/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node } from "@/shared/sim/diagram";
import { GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = simulate(THUMBNAIL_SCENARIO.params, THUMBNAIL_SCENARIO.seed);
const STILL_MS = (RUN.requests.find(isSlowRequest)?.startAt ?? 0) + RUN.params.fastMaxMs + 20;
const ROOT = { x: 22, y: 34 } as const;
const GRID_CENTER = { x: 128, y: 36 } as const;
const PITCH = 6;
const STRIP = { x: 8, w: 160, base: 104, h: 26 } as const;
const MAX_MS = 420;

/**
 * The card loop: the same model, stage helpers and copy as the story. Each request fans out to
 * 100 leaves; most requests wait on one amber leaf, and their bars in the strip stand tall.
 */
export function TailLatencyAmplificationThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(RUN.endMs + HOLD_MS, STILL_MS);
  const { current, elapsed, finished } = frameAt(RUN, Math.min(time, RUN.endMs));
  const barW = STRIP.w / RUN.params.requests;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane
            points={[
              [ROOT.x + 16, ROOT.y],
              [GRID_CENTER.x - 5 * PITCH - 4, GRID_CENTER.y],
            ]}
            tone="on"
            weight={1}
          />
          <Node
            x={ROOT.x}
            y={ROOT.y}
            w={30}
            h={24}
            radius={5}
            role="service"
            glyph="client"
            glyphScale={0.6}
          />
          {current?.calls.map((call, index) => {
            const { x, y } = leafPosition(index, RUN.params.leaves, 10, PITCH);
            return (
              <circle
                key={index}
                cx={GRID_CENTER.x + x}
                cy={GRID_CENTER.y + y}
                r={2.1}
                fill={leafFill(leafState(call, current, elapsed, RUN.params.hedgeAfterMs))}
              />
            );
          })}
          <path d={`M${STRIP.x} ${STRIP.base + 0.5}H${STRIP.x + STRIP.w}`} stroke={GRID} />
          {finished.map((request) => {
            const h = Math.max(1, (Math.min(request.latencyMs, MAX_MS) / MAX_MS) * STRIP.h);
            return (
              <rect
                key={request.id}
                x={STRIP.x + request.id * barW + 0.5}
                y={STRIP.base - h}
                width={Math.max(1.5, barW - 2)}
                height={h}
                rx={0.8}
                fill={toneColor(barTone(isSlowRequest(request)))}
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
