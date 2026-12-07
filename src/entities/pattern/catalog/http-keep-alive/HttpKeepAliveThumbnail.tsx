import { COPY } from "@/entities/pattern/catalog/http-keep-alive/copy";
import {
  SCENES,
  THUMBNAIL_SCENARIO,
  type TimelineRow,
  type TimelineScene,
} from "@/entities/pattern/catalog/http-keep-alive/simulation";
import {
  latencyHeight,
  outcomeColor,
  timeX,
} from "@/entities/pattern/catalog/http-keep-alive/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const X0 = 10;
const X1 = 166;
const ROW_H = 34;
const NEW = SCENES.new as TimelineScene;
const REUSE = SCENES.reuse as TimelineScene;
const ROWS: readonly { readonly row: TimelineRow; readonly base: number }[] = [
  { row: NEW.rows[0]!, base: 48 },
  { row: REUSE.rows[0]!, base: 98 },
];
const END_MS = NEW.endMs;

/**
 * The card loop: the latency of 20 GETs on a new connection each (top) and over one reused
 * connection (bottom), on one time axis. Only the bottom row drops to one round trip and ends
 * early.
 */
export function HttpKeepAliveThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = Math.min(1, elapsed / THUMBNAIL_SCENARIO.playMs) * END_MS;
  const x = (at: number) => timeX(END_MS, at, X0, X1);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROWS.map(({ row, base }) => (
            <g key={row.run}>
              <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
              {row.requests.map((request, index) => {
                if (request.sent > now) return null;
                const waited = Math.min(request.took, now - request.sent);
                return (
                  <line
                    key={index}
                    x1={x(request.sent) + 1.5}
                    x2={x(request.sent) + 1.5}
                    y1={base}
                    y2={base - latencyHeight(waited, NEW.maxMs, ROW_H)}
                    stroke={outcomeColor(request.outcome)}
                    strokeWidth={3}
                  />
                );
              })}
            </g>
          ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
