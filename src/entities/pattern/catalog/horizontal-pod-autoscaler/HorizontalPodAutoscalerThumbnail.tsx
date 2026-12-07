import { COPY } from "@/entities/pattern/catalog/horizontal-pod-autoscaler/copy";
import {
  LOAD,
  MAX_PODS,
  READY,
  THUMB,
} from "@/entities/pattern/catalog/horizontal-pod-autoscaler/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { ROLE_FILL, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 5_200;
const PERIOD_MS = PLAY_MS + 1_600;
const STILL_AT_MS = 2_600;

const X0 = 12;
const X1 = 164;
const LOAD_BASE = 34;
const LOAD_H = 22;
const POD = 14;
const POD_Y = 46;
const STRIP_BASE = 104;
const CELL_H = 3;

/**
 * The card loop of hpa/overload: request bars grow when the load steps up; Pods appear (dashed while
 * starting, blue when Ready) a few buckets later, stay through the stabilization window after the
 * load drops, then fewer remain. The strip below counts Ready Pods over time.
 */
export function HorizontalPodAutoscalerThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const buckets = THUMB.sent.length;
  const index = Math.min(buckets - 1, Math.floor(Math.min(1, elapsed / PLAY_MS) * buckets));
  const step = (X1 - X0) / buckets;
  const maxSent = Math.max(1, ...THUMB.sent);
  const ready = THUMB.ready[index] ?? 0;
  const pods = Math.max(ready, THUMB.pods[index] ?? 0);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {THUMB.sent.slice(0, index + 1).map((sent, i) => {
            const h = (sent / maxSent) * LOAD_H;
            return (
              <rect
                key={i}
                x={X0 + i * step}
                y={LOAD_BASE - h}
                width={Math.max(1, step - 0.5)}
                height={h}
                fill={LOAD}
              />
            );
          })}
          <line x1={X0} x2={X1} y1={LOAD_BASE} y2={LOAD_BASE} stroke={WIRE} strokeWidth={0.8} />
          {Array.from({ length: pods }, (_, i) => (
            <rect
              key={i}
              x={X0 + i * (POD + 5)}
              y={POD_Y}
              width={POD}
              height={POD}
              rx={2}
              fill={i < ready ? READY : ROLE_FILL.service}
              stroke={READY}
              strokeWidth={0.9}
              strokeDasharray={i < ready ? undefined : "2 1.5"}
            />
          ))}
          <Label x={X1} y={POD_Y + POD + 12} anchor="end" size={8} mono tone="on">
            {copy.thumb.pods(ready)}
          </Label>
          <line x1={X0} x2={X1} y1={STRIP_BASE} y2={STRIP_BASE} stroke={WIRE} strokeWidth={0.8} />
          {THUMB.ready
            .slice(0, index + 1)
            .map((n, i) =>
              Array.from({ length: Math.min(MAX_PODS, n) }, (_, c) => (
                <rect
                  key={`${i}-${c}`}
                  x={X0 + i * step}
                  y={STRIP_BASE - (c + 1) * CELL_H}
                  width={Math.max(1, step - 0.5)}
                  height={CELL_H - 0.7}
                  fill={READY}
                />
              )),
            )}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
