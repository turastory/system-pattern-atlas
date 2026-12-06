import { COPY } from "@/entities/pattern/catalog/structured-logging/copy";
import {
  FALSE,
  IDLE,
  MATCHED,
  MISSED,
  share,
  THUMB_QUERY,
  THUMB_TIMING,
} from "@/entities/pattern/catalog/structured-logging/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const X0 = 14;
const W = 148;
const UNIT = W / (THUMB_QUERY.truth + 4);

/**
 * The card loop: the same question goes to grep over printf lines and to jq over JSON lines. grep
 * fills with found users, then shows amber misses and red false matches; jq reaches the truth.
 */
export function StructuredLoggingThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMB_TIMING.periodMs, THUMB_TIMING.stillAtMs);
  const grow = share(elapsed, THUMB_TIMING.fillMs);
  const isDone = elapsed >= THUMB_TIMING.fillMs;
  const rows = [
    { label: copy.thumbGrep, r: THUMB_QUERY.grep, y: 40 },
    { label: copy.thumbJq, r: THUMB_QUERY.jq, y: 78 },
  ];
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Label x={88} y={13} size={8} mono weight={700}>
            {copy.thumbTitle}
          </Label>
          {rows.map(({ label, r, y }) => {
            const correct = (r.found - r.falseMatches) * UNIT * grow;
            const falses = r.falseMatches * UNIT * grow;
            const misses = r.misses * UNIT;
            const isClean = r.misses + r.falseMatches === 0;
            return (
              <g key={label}>
                <Label x={X0} y={y - 9} anchor="start" size={8} mono tone="on">
                  {label}
                </Label>
                {isDone ? (
                  <Label
                    x={X0 + W}
                    y={y - 9}
                    anchor="end"
                    size={8}
                    mono
                    weight={700}
                    tone={isClean ? "probe" : "fail"}
                  >
                    {`${r.found}/${THUMB_QUERY.truth}`}
                  </Label>
                ) : null}
                <rect x={X0} y={y} width={W} height={10} rx={2} fill={IDLE} opacity={0.25} />
                <rect x={X0} y={y} width={correct} height={10} fill={MATCHED} />
                <rect x={X0 + correct} y={y} width={falses} height={10} fill={FALSE} />
                {isDone && misses > 0 ? (
                  <rect x={X0 + correct + falses} y={y} width={misses} height={10} fill={MISSED} />
                ) : null}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
