import { COPY } from "@/entities/pattern/catalog/dark-launch/copy";
import { LANES, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/dark-launch/simulation";
import { latencyY, markColor, timeX } from "@/entities/pattern/catalog/dark-launch/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const X0 = 12;
const X1 = 164;
const SCENE = LANES.shadow;

/**
 * The card loop: the shadow run. Users' answers stay low on the top lane while each copy reaches
 * v2 on the lower lane; five copies come back different.
 */
export function DarkLaunchThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = Math.min(1, elapsed / THUMBNAIL_SCENARIO.playMs) * SCENE.endMs;
  const x = (at: number) => timeX(SCENE.endMs, at, X0, X1);
  const y = (ms: number) => latencyY(ms, 180, 14, 52);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <line x1={X0} x2={X1} y1={52} y2={52} stroke={GRID} />
          {SCENE.requests.map((request, index) =>
            request.sent + request.latency <= now ? (
              <circle
                key={index}
                cx={x(request.sent)}
                cy={y(request.latency)}
                r={1.2}
                fill={markColor("v1")}
              />
            ) : null,
          )}
          <line x1={X0} x2={X1} y1={92} y2={92} stroke={GRID} />
          {SCENE.comparisons.map((comparison, index) =>
            comparison.at <= now ? (
              <line
                key={index}
                x1={x(comparison.at)}
                x2={x(comparison.at)}
                y1={comparison.isMatch ? 82 : 66}
                y2={92}
                stroke={markColor(comparison.isMatch ? "match" : "mismatch")}
                strokeWidth={comparison.isMatch ? 0.7 : 2}
              />
            ) : null,
          )}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
