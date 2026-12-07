import { COPY } from "@/entities/pattern/catalog/symptom-based-alerting/copy";
import {
  axisX,
  BAND,
  CAUSE,
  SYMPTOM,
  THUMB,
  UNDER,
} from "@/entities/pattern/catalog/symptom-based-alerting/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded run. */
const PLAY_MS = 4_200;
const PERIOD_MS = PLAY_MS + 2_000;
const STILL_AT_MS = PLAY_MS + 100;

const P0 = 40;
const P1 = 170;

/**
 * The card loop: the error ratio users got over three incidents; cause pages light up in the
 * first and last, where users saw nothing, and a symptom page only in the middle one.
 */
export function SymptomThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const now = Math.min(1, elapsed / PLAY_MS) * THUMB.endS;
  const x = (s: number) => axisX(s, 0, THUMB.endS, P0, P1);
  const top = 12;
  const h = 34;
  const y = (v: number) => top + h - Math.min(1, v / 0.33) * h;
  const points = THUMB.errorRatio
    .map((v, k) => ({ s: THUMB.firstS + k * THUMB.stepS, v }))
    .filter((p) => p.s <= now);
  const rows = [
    { label: copy.kind.cause, firing: THUMB.cause, color: CAUSE, top: 62 },
    { label: copy.kind.symptom, firing: THUMB.symptom, color: SYMPTOM, top: 82 },
  ] as const;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {THUMB.windows.map(([a, b]) => (
            <rect key={a} x={x(a)} y={top - 4} width={x(b) - x(a)} height={92} fill={BAND} />
          ))}
          <Label x={4} y={top + 6} anchor="start" size={7.5} mono tone="on">
            {copy.thumbErrors}
          </Label>
          {points.slice(1).map((p, k) => (
            <line
              key={p.s}
              x1={x(points[k]!.s)}
              x2={x(p.s)}
              y1={y(points[k]!.v)}
              y2={y(p.v)}
              stroke={UNDER}
              strokeWidth={1.3}
            />
          ))}
          {rows.map((row) => (
            <g key={row.label}>
              <Label x={4} y={row.top + 5} anchor="start" size={7.5} mono tone="on">
                {row.label}
              </Label>
              <rect x={P0} y={row.top} width={P1 - P0} height={10} fill="#f3f4f6" />
              {row.firing
                .filter(([a]) => a <= now)
                .map(([a, b]) => (
                  <rect
                    key={a}
                    x={x(a)}
                    y={row.top}
                    width={x(Math.min(b, now)) - x(a)}
                    height={10}
                    fill={row.color}
                  />
                ))}
            </g>
          ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
