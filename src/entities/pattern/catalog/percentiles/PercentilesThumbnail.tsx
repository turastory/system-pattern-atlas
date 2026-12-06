import { COPY } from "@/entities/pattern/catalog/percentiles/copy";
import {
  endMs,
  simulate,
  stats,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/percentiles/simulation";
import {
  arrivalX,
  dotTone,
  HOLD_MS,
  latencyY,
  type Plot,
} from "@/entities/pattern/catalog/percentiles/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID, INK, STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = simulate(THUMBNAIL_SCENARIO.params, THUMBNAIL_SCENARIO.seed);
const END = endMs(RUN);
const PLOT: Plot = { x: 10, w: 156, base: 100, h: 84, maxMs: 320 };

/**
 * The card loop: the same model, stage helpers and copy as the story. Dots are requests by
 * arrival time and latency; the dashed line is the running mean, the amber line the running p99.
 * When the pause hits, p99 jumps and the mean barely moves.
 */
export function PercentilesThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(END + HOLD_MS, THUMBNAIL_SCENARIO.stillAtMs);
  const now = Math.min(time, END);
  const current = stats(RUN, now);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <path
            d={`M${PLOT.x} ${PLOT.base - PLOT.h}V${PLOT.base}H${PLOT.x + PLOT.w}`}
            stroke={GRID}
            fill="none"
          />
          {RUN.requests
            .filter((request) => request.atMs + request.latencyMs <= now)
            .map((request) => (
              <circle
                key={request.id}
                cx={arrivalX(PLOT, RUN, request.atMs)}
                cy={latencyY(PLOT, request.latencyMs)}
                r={0.9}
                fill={toneColor(dotTone(request))}
              />
            ))}
          {current ? (
            <>
              <path
                d={`M${PLOT.x} ${latencyY(PLOT, current.meanMs)}H${PLOT.x + PLOT.w}`}
                stroke={INK}
                strokeWidth={1}
                strokeDasharray="3 2"
              />
              <path
                d={`M${PLOT.x} ${latencyY(PLOT, current.p99Ms)}H${PLOT.x + PLOT.w}`}
                stroke={STATE.block.strong}
                strokeWidth={1.3}
              />
            </>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
