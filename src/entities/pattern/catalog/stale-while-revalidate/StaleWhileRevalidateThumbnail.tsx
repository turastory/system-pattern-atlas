import { COPY } from "@/entities/pattern/catalog/stale-while-revalidate/copy";
import {
  SWR_RUNS,
  THUMBNAIL_END_MS,
  THUMBNAIL_SCENARIO,
  type SwrRun,
} from "@/entities/pattern/catalog/stale-while-revalidate/simulation";
import {
  answerColor,
  latencyHeight,
  timeX,
} from "@/entities/pattern/catalog/stale-while-revalidate/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const X0 = 8;
const X1 = 168;
const ROW_H = 36;
const ROWS: readonly { readonly scene: SwrRun; readonly base: number }[] = [
  { scene: SWR_RUNS.plain, base: 50 },
  { scene: SWR_RUNS.swr, base: 100 },
];

/**
 * The card loop: request latencies of the plain run (top) and the swr run (bottom), first 6 s.
 * When the copy expires, the top row waits for the origin again; the bottom row answers at once.
 */
export function StaleWhileRevalidateThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = Math.min(1, elapsed / THUMBNAIL_SCENARIO.playMs) * THUMBNAIL_END_MS;
  const x = (at: number) => timeX(THUMBNAIL_END_MS, at, X0, X1);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROWS.map(({ scene, base }) => (
            <g key={scene.id}>
              <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
              {scene.requests.map((request, index) => {
                if (request.sent > now || request.sent > THUMBNAIL_END_MS) return null;
                const waited = Math.min(request.latency, now - request.sent);
                return (
                  <line
                    key={index}
                    x1={x(request.sent)}
                    x2={x(request.sent)}
                    y1={base}
                    y2={base - latencyHeight(waited, ROW_H)}
                    stroke={answerColor(request.answer)}
                    strokeWidth={2.4}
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
