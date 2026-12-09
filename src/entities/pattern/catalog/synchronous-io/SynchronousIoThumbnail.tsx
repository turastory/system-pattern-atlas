import { COPY } from "@/entities/pattern/catalog/synchronous-io/copy";
import {
  THUMB_RUNS,
  THUMB_THREADS,
  THUMBNAIL_TIMING,
} from "@/entities/pattern/catalog/synchronous-io/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { PermitPool } from "@/shared/sim/permits";
import { Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/**
 * The card loop: two pools of 20 threads take the same requests with 2 s I/O calls. The
 * synchronous pool fills with waiting threads and a queue builds; the asynchronous one barely
 * uses a thread.
 */
export function SynchronousIoThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_TIMING.periodMs, THUMBNAIL_TIMING.stillAtMs);
  const share = Math.min(1, elapsed / THUMBNAIL_TIMING.playMs);
  const lanes = [
    { y: 14, label: copy.thumb.blocking, run: THUMB_RUNS.blocking },
    { y: 62, label: copy.thumb.async, run: THUMB_RUNS.async },
  ];
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {lanes.map((lane) => {
            const { timeline } = lane.run;
            const sample =
              timeline[Math.min(timeline.length - 1, Math.floor(share * timeline.length))]!;
            const isFull = sample.busy >= THUMB_THREADS;
            return (
              <g key={lane.label}>
                <Label x={10} y={lane.y} anchor="start" size={8.5} mono weight={700} tone="on">
                  {lane.label}
                </Label>
                <Label
                  x={166}
                  y={lane.y}
                  anchor="end"
                  size={8.5}
                  mono
                  weight={700}
                  tone={sample.queued > 0 ? "block" : "on"}
                >
                  {copy.thumb.queued(sample.queued)}
                </Label>
                <PermitPool
                  x={10}
                  y={lane.y + 7}
                  w={156}
                  h={28}
                  size={THUMB_THREADS}
                  rows={2}
                  pad={4}
                  gap={2}
                  permits={Array.from({ length: sample.busy }, () => ({
                    tone: lane.run === THUMB_RUNS.blocking ? ("block" as const) : ("on" as const),
                  }))}
                  tone={isFull ? "block" : undefined}
                />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
