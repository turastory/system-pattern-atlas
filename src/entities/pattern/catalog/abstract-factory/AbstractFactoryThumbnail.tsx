import { COPY } from "@/entities/pattern/catalog/abstract-factory/copy";
import { RECORDED } from "@/entities/pattern/catalog/abstract-factory/recordedRuns";
import { jobFailed, THUMBNAIL } from "@/entities/pattern/catalog/abstract-factory/simulation";
import { jobTone, litCount } from "@/entities/pattern/catalog/abstract-factory/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/**
 * The card loop: two rows of 20 jobs. Top row, a local blob store with the shared queue: every
 * job host b takes turns red. Bottom row, both products from one family: every job turns green.
 */
export function AbstractFactoryThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const lit = litCount(RECORDED.uploads, share);
  const mixed = RECORDED.mixrun.perproduct.find((run) => run.failed > 0);
  const family = RECORDED.mixrun.factory[0];
  const rows = [
    { run: mixed, y: 36 },
    { run: family, y: 78 },
  ];
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {rows.map(({ run, y }) =>
            run ? (
              <g key={run.config}>
                <rect
                  x={8}
                  y={y - 14}
                  width={160}
                  height={28}
                  rx={4}
                  fill={ROLE_FILL.worker}
                  stroke={INK}
                  strokeWidth={0.6}
                />
                {Array.from({ length: RECORDED.uploads }, (_, index) => {
                  const tone = jobTone(jobFailed(run, index), index < lit);
                  return (
                    <circle
                      key={index}
                      cx={17 + index * 7.6}
                      cy={y}
                      r={2.8}
                      fill={tone ? toneColor(tone) : ROLE_FILL.client}
                      stroke={tone ? toneColor(tone) : INK}
                      strokeWidth={0.6}
                    />
                  );
                })}
              </g>
            ) : null,
          )}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
