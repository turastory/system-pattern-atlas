import { COPY } from "@/entities/pattern/catalog/property-based-testing/copy";
import { RECORDED } from "@/entities/pattern/catalog/property-based-testing/recordedRuns";
import {
  shownLength,
  THUMBNAIL,
} from "@/entities/pattern/catalog/property-based-testing/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const INPUTS = 6;

/**
 * The card loop: generated inputs pass through the function green, the last one comes out red,
 * and its bar shrinks to the ten-letter counterexample.
 */
export function PropertyBasedTestingThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.85));
  const flow = Math.min(1, share / 0.45);
  const sent = Math.floor(flow * INPUTS);
  const failedOut = sent >= INPUTS;
  const raw = RECORDED.roundtrip.runs.firstRaw.length;
  const length = shownLength(share, 0.5, 0.9);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <rect x={70} y={14} width={36} height={24} rx={3} fill={ROLE_FILL.service} stroke={INK} />
          <line x1={10} y1={26} x2={70} y2={26} stroke={GRID} />
          <line x1={106} y1={26} x2={166} y2={26} stroke={GRID} />
          {Array.from({ length: sent }, (_, i) => {
            const last = i === INPUTS - 1;
            return (
              <circle
                key={i}
                cx={116 + i * 9}
                cy={26}
                r={3.5}
                fill={last ? toneColor("fail") : toneColor("probe")}
                fillOpacity={last ? 1 : 0.5}
                stroke={last ? toneColor("fail") : toneColor("probe")}
              />
            );
          })}
          {failedOut ? (
            <g>
              <rect x={10} y={64} width={156} height={14} rx={2} fill="none" stroke={GRID} />
              <rect
                x={10}
                y={64}
                width={(length / raw) * 156}
                height={14}
                rx={2}
                fill={toneColor("fail")}
                fillOpacity={0.3}
                stroke={toneColor("fail")}
              />
            </g>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
