import { COPY } from "@/entities/pattern/catalog/burn-rate-alert/copy";
import {
  axisX,
  BAND,
  clip,
  FIRE,
  THUMB,
  UNDER,
} from "@/entities/pattern/catalog/burn-rate-alert/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded run. */
const PLAY_MS = 4_200;
const PERIOD_MS = PLAY_MS + 2_000;
const STILL_AT_MS = PLAY_MS + 100;

const P0 = 44;
const P1 = 170;
const N = THUMB.ratio5m.length;
const FROM = THUMB.fromS;
const TO = THUMB.fromS + (N - 1) * THUMB.stepS;

/**
 * The card loop: a 30-minute outage in the 5m error ratio, and two alerts that both fire about
 * 4 minutes in; the 1h window alone keeps firing almost an hour after recovery, the 1h and 5m
 * pair stops 4.5 minutes after.
 */
export function BurnRateThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const now = FROM + Math.min(1, elapsed / PLAY_MS) * (TO - FROM);
  const x = (s: number) => axisX(s, FROM, TO, P0, P1);
  const top = 14;
  const h = 34;
  const y = (v: number) => top + h - Math.min(1, v / 0.21) * h;
  const shown = THUMB.ratio5m
    .map((v, k) => ({ s: FROM + k * THUMB.stepS, v }))
    .filter((p) => p.s <= now);
  const bars = [
    { label: "1h", firing: THUMB.single, top: 64 },
    { label: "1h+5m", firing: THUMB.fastpair, top: 84 },
  ] as const;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <rect x={x(0)} y={top - 4} width={x(THUMB.caseEndS) - x(0)} height={94} fill={BAND} />
          <Label x={4} y={top + 6} anchor="start" size={8} mono tone="on">
            5m
          </Label>
          {shown.slice(1).map((p, k) => (
            <line
              key={p.s}
              x1={x(shown[k]!.s)}
              x2={x(p.s)}
              y1={y(shown[k]!.v)}
              y2={y(p.v)}
              stroke={UNDER}
              strokeWidth={1.3}
            />
          ))}
          {bars.map((bar) => {
            const part = clip(bar.firing, FROM, Math.min(TO, now));
            return (
              <g key={bar.label}>
                <Label x={4} y={bar.top + 5} anchor="start" size={7.5} mono tone="on">
                  {bar.label}
                </Label>
                <rect x={P0} y={bar.top} width={P1 - P0} height={10} fill="#f3f4f6" />
                {part ? (
                  <rect
                    x={x(part[0])}
                    y={bar.top}
                    width={x(part[1]) - x(part[0])}
                    height={10}
                    fill={FIRE}
                  />
                ) : null}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
