import { COPY } from "@/entities/pattern/catalog/fail-fast/copy";
import { RECORDED } from "@/entities/pattern/catalog/fail-fast/recordedRuns";
import { lazyProgress, THUMBNAIL } from "@/entities/pattern/catalog/fail-fast/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const STRIP_X = 46;
const STRIP_W = 122;
/** The thumbnail shows the first 200 requests of the lazy run, so the first failure is visible. */
const SHOWN = 200;

/**
 * The card loop: top, the lazy service fills a strip of answered requests and turns red at the
 * first refund; bottom, the checked service stops at once with exit 1 and answers nothing.
 */
export function FailFastThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.85));
  const { done } = lazyProgress((share * SHOWN) / RECORDED.startup.lazy.requests);
  const failures = RECORDED.startup.lazy.failAt.filter((at) => at <= done);
  const exited = share > 0.12;
  const xOf = (request: number) => STRIP_X + (request / SHOWN) * STRIP_W;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <rect x={8} y={20} width={30} height={20} rx={3} fill={ROLE_FILL.service} stroke={INK} />
          <rect x={STRIP_X} y={24} width={STRIP_W} height={12} rx={2} fill="none" stroke={GRID} />
          <rect
            x={STRIP_X}
            y={24}
            width={xOf(done) - STRIP_X}
            height={12}
            rx={2}
            fill={ROLE_FILL.service}
            stroke={INK}
            strokeWidth={0.5}
          />
          {failures.map((at) => (
            <rect
              key={at}
              x={xOf(at) - 1.5}
              y={20}
              width={3}
              height={20}
              fill={toneColor("fail")}
            />
          ))}
          <rect
            x={8}
            y={70}
            width={30}
            height={20}
            rx={3}
            fill={exited ? toneColor("fail") : ROLE_FILL.service}
            fillOpacity={exited ? 0.3 : 1}
            stroke={exited ? toneColor("fail") : INK}
          />
          {exited ? (
            <Label x={STRIP_X + 6} y={80} anchor="start" size={9} mono weight={700} tone="fail">
              {copy.exit(RECORDED.startup.strict.exit)}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
