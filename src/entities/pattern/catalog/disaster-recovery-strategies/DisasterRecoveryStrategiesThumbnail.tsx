import { COPY } from "@/entities/pattern/catalog/disaster-recovery-strategies/copy";
import { RECORDED } from "@/entities/pattern/catalog/disaster-recovery-strategies/recordedRuns";
import {
  caseOf,
  eventAt,
  STRATEGIES,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/disaster-recovery-strategies/simulation";
import {
  binRequests,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/disaster-recovery-strategies/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads the four recorded cases once. */
const ROWS = STRATEGIES.map((strategy) => caseOf(RECORDED, strategy));
const STRIP: Strip = { x: 12, w: 152, from: THUMBNAIL_SCENARIO.from, to: THUMBNAIL_SCENARIO.to };
const LENGTH = (THUMBNAIL_SCENARIO.to - THUMBNAIL_SCENARIO.from) * THUMBNAIL_SCENARIO.slow;
const BIN_MS = 250;
const ROW_H = 20;
const ROW_BASE = [30, 56, 82, 108] as const;

/**
 * The card loop: the four recorded strategies through the same model and stage helpers as the
 * chapter scenes. Backup and restore turns amber at the loss; every row fails red until its
 * recovery ends.
 */
export function DisasterRecoveryStrategiesThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + THUMBNAIL_SCENARIO.hold, LENGTH);
  const at = THUMBNAIL_SCENARIO.from + Math.min(time, LENGTH) / THUMBNAIL_SCENARIO.slow;
  const unit = ROW_H / ((100 * BIN_MS) / 1000) / 1.1;
  const barW = (STRIP.w / (STRIP.to - STRIP.from)) * BIN_MS - 1;
  const x0 = stripX(STRIP, 0);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROWS.map((rc, index) => {
            const base = ROW_BASE[index] ?? 0;
            const recovered = eventAt(rc, "recovered") ?? Infinity;
            return (
              <g key={rc.case}>
                <line
                  x1={STRIP.x}
                  x2={STRIP.x + STRIP.w}
                  y1={base}
                  y2={base}
                  stroke={GRID}
                  strokeWidth={0.8}
                />
                {binRequests(rc.requests, 0, STRIP, at, BIN_MS).map((bin) => {
                  const parts: [number, Tone][] = [
                    [bin.kept, "on"],
                    [bin.lost, "block"],
                    [bin.failed, "fail"],
                  ];
                  let top = base;
                  return (
                    <g key={bin.from}>
                      {parts.map(([n, tone]) => {
                        const h = Math.min(n * unit, top - (base - ROW_H));
                        top -= h;
                        return n > 0 ? (
                          <rect
                            key={tone}
                            x={stripX(STRIP, bin.from) + 0.5}
                            y={top}
                            width={barW}
                            height={h}
                            fill={toneColor(tone)}
                            opacity={tone === "on" ? 0.35 : 0.9}
                          />
                        ) : null;
                      })}
                    </g>
                  );
                })}
                {at >= recovered ? (
                  <rect
                    x={stripX(STRIP, recovered) - 1}
                    y={base - ROW_H - 2}
                    width={2}
                    height={ROW_H + 2}
                    fill={toneColor("on")}
                  />
                ) : null}
              </g>
            );
          })}
          {at >= 0 ? (
            <rect x={x0 - 1} y={6} width={2} height={104} fill={toneColor("fail")} />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
