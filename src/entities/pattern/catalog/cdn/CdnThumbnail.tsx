import { COPY } from "@/entities/pattern/catalog/cdn/copy";
import {
  THUMBNAIL_SCENARIO,
  TIMELINES,
  type TimelineRun,
} from "@/entities/pattern/catalog/cdn/simulation";
import { answerColor, timeX, ttfbHeight } from "@/entities/pattern/catalog/cdn/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const X0 = 10;
const X1 = 166;
const ROW_H = 36;
const ROWS: readonly { readonly scene: TimelineRun; readonly base: number }[] = [
  { scene: TIMELINES.direct, base: 50 },
  { scene: TIMELINES.edge, base: 100 },
];
const END_MS = Math.max(TIMELINES.direct.endMs, TIMELINES.edge.endMs);

/**
 * The card loop: TTFB of each request straight to the distant origin (top) and through the
 * nearby edge (bottom). Both start with one full trip; only the bottom row then drops to a few ms.
 */
export function CdnThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = Math.min(1, elapsed / THUMBNAIL_SCENARIO.playMs) * END_MS;
  const x = (at: number) => timeX(END_MS, at, X0, X1);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROWS.map(({ scene, base }) => (
            <g key={scene.id}>
              <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
              {scene.requests.map((request, index) => {
                if (request.sent > now) return null;
                const waited = Math.min(request.ttfb, now - request.sent);
                return (
                  <line
                    key={index}
                    x1={x(request.sent)}
                    x2={x(request.sent)}
                    y1={base}
                    y2={base - ttfbHeight(waited, ROW_H)}
                    stroke={answerColor(request.answer)}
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
