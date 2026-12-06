import { COPY } from "@/entities/pattern/catalog/connection-pooling/copy";
import {
  COLOR,
  requestParts,
  THUMB_REQUESTS,
  timeX,
} from "@/entities/pattern/catalog/connection-pooling/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 3_600;
const PERIOD_MS = PLAY_MS + 2_000;
const STILL_AT_MS = PLAY_MS + 100;

const END_MS = 36;
const X0 = 14;
const X1 = 162;
const LANES = [
  { y: 32, items: THUMB_REQUESTS.connect },
  { y: 68, items: THUMB_REQUESTS.pool },
] as const;

/**
 * The card loop: the first 36 ms of requests with a connection each (top) and through a pool
 * (bottom). Amber is opening a connection; the pooled lane opens one and then only queries.
 */
export function ConnectionPoolingThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const now = Math.min(1, elapsed / PLAY_MS) * END_MS;
  const x = (at: number) => timeX(END_MS, at, X0, X1);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {LANES.map((lane) => (
            <g key={lane.y}>
              <line
                x1={X0}
                x2={X1}
                y1={lane.y + 7}
                y2={lane.y + 7}
                stroke={WIRE}
                strokeWidth={0.8}
              />
              {lane.items.map(([start, ms, connectMs], index) => {
                if (start >= END_MS || start > now) return null;
                const parts = requestParts(start, ms, connectMs, now);
                const x0 = x(start);
                const xc = x(start + parts.connect);
                const xq = x(start + parts.connect + parts.query);
                return (
                  <g key={index}>
                    {parts.connect > 0 ? (
                      <rect
                        x={x0}
                        y={lane.y}
                        width={Math.max(0.8, xc - x0)}
                        height={14}
                        fill={COLOR.connect}
                      />
                    ) : null}
                    {parts.query > 0 ? (
                      <rect
                        x={xc}
                        y={lane.y}
                        width={Math.max(0.8, xq - xc - 0.6)}
                        height={14}
                        fill={COLOR.query}
                      />
                    ) : null}
                  </g>
                );
              })}
            </g>
          ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
