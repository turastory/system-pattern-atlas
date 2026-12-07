import { COPY } from "@/entities/pattern/catalog/dependency-injection/copy";
import { TESTS } from "@/entities/pattern/catalog/dependency-injection/recordedRuns";
import {
  recordedResults,
  THUMBNAIL_ROWS,
} from "@/entities/pattern/catalog/dependency-injection/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const BEAT_MS = 420;
const LENGTH = TESTS.length * BEAT_MS;
const HOLD_MS = 1_600;

/**
 * The card loop: top, a service with its three dependencies built inside it; bottom, the same
 * service with them plugged in from outside. The six tests run on both rows with no
 * infrastructure: the top row fails five, the bottom row passes all six.
 */
export function DependencyInjectionThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + HOLD_MS, LENGTH);
  const shown = Math.min(TESTS.length, Math.floor(time / BEAT_MS) + (time >= LENGTH ? 0 : 1));
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {THUMBNAIL_ROWS.map((row, r) => {
            const y = 14 + r * 50;
            const inside = r === 0;
            const tones: Tone[] = recordedResults(row)
              .slice(0, shown)
              .map((pass) => (pass ? "on" : "fail"));
            return (
              <g key={row}>
                <rect
                  x={inside ? 10 : 30}
                  y={y}
                  width={44}
                  height={34}
                  rx={4}
                  fill={ROLE_FILL.service}
                  stroke={INK}
                  strokeWidth={0.9}
                />
                {[0, 1, 2].map((i) => (
                  <g key={i}>
                    {inside ? null : (
                      <path d={`M${18} ${y + 7 + i * 10}H${30}`} stroke={INK} strokeWidth={0.8} />
                    )}
                    <rect
                      x={inside ? 16 + i * 13 : 8}
                      y={inside ? y + 13 : y + 4 + i * 10}
                      width={inside ? 9 : 10}
                      height={inside ? 9 : 6}
                      rx={1.5}
                      fill={ROLE_FILL.store}
                      stroke={INK}
                      strokeWidth={0.7}
                    />
                  </g>
                ))}
                <Cells x={84} y={y + 10} w={84} h={14} slots={TESTS.length} tones={tones} gap={2} />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
