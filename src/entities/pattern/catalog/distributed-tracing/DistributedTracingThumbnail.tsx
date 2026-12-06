import { COPY } from "@/entities/pattern/catalog/distributed-tracing/copy";
import {
  endMs,
  simulate,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/distributed-tracing/simulation";
import {
  HOLD_MS,
  hotSpanId,
  PLAY_SCALE,
  spanSoFar,
  waterfall,
} from "@/entities/pattern/catalog/distributed-tracing/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID } from "@/shared/sim/palette";
import { TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SPANS = simulate(THUMBNAIL_SCENARIO.params);
const END = endMs(SPANS);
const ROWS = waterfall(SPANS);
const HOT = hotSpanId(SPANS);
const SCALE: TimeScale = { x: 12, w: 152, maxMs: END };

/**
 * The card loop: the story's slow request as a trace waterfall, drawn with the same model and
 * stage helpers. Once the request ends, the span with the most self
 * time (fraud.check) turns amber.
 */
export function DistributedTracingThumbnail() {
  const copy = COPY[useLocale()];
  const play = END * PLAY_SCALE;
  const time = useLoopTime(play + HOLD_MS, THUMBNAIL_SCENARIO.stillAtMs * PLAY_SCALE);
  const now = time / PLAY_SCALE;
  const isDone = time >= play;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROWS.map((row, index) => {
            const y = 16 + index * 16;
            const isHot = isDone && row.span.spanId === HOT;
            const span = spanSoFar(row.span, now, isHot ? "block" : "on");
            return (
              <g key={row.span.spanId}>
                <path d={`M${SCALE.x} ${y}H${SCALE.x + SCALE.w}`} stroke={GRID} strokeWidth={0.6} />
                {span ? <TimeRow scale={SCALE} y={y} h={8} spans={[span]} /> : null}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
