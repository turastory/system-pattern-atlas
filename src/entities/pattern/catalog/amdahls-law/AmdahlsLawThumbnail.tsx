import { limit } from "@/snippets/amdahls-law/amdahl";

import { COPY } from "@/entities/pattern/catalog/amdahls-law/copy";
import { curve, MODEL_N, THUMBNAIL } from "@/entities/pattern/catalog/amdahls-law/simulation";
import { chartY, linePath, revealed } from "@/entities/pattern/catalog/amdahls-law/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const FRAME = { x0: 14, x1: 162, y0: 100, y1: 12, maxN: 16, maxY: 8 };

/**
 * The card loop: Amdahl's curve for s = 0.2 drawn from 1 to 16 processors bends under its dashed
 * limit of 5, while the dashed ideal diagonal keeps climbing.
 */
export function AmdahlsLawThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const upto = revealed(share, FRAME.maxN);
  const ns = MODEL_N.filter((n) => n <= upto);
  const lim = chartY(limit(THUMBNAIL.s), FRAME);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <line x1={FRAME.x0} y1={FRAME.y0} x2={FRAME.x1} y2={FRAME.y0} stroke={INK} />
          <line
            x1={FRAME.x0}
            y1={lim}
            x2={FRAME.x1}
            y2={lim}
            stroke={toneColor("block")}
            strokeDasharray="3 3"
          />
          <path
            d={linePath(
              ns.filter((n) => n <= FRAME.maxY).map((n) => ({ n, speedup: n })),
              FRAME,
            )}
            fill="none"
            stroke={WIRE}
            strokeDasharray="3 3"
          />
          <path
            d={linePath(
              curve(THUMBNAIL.s).filter((point) => point.n <= upto),
              FRAME,
            )}
            fill="none"
            stroke={toneColor("block")}
            strokeWidth={2.4}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
