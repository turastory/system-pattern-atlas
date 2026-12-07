import { COPY } from "@/entities/pattern/catalog/error-budget/copy";
import {
  axisX,
  GUIDE,
  OVER,
  THUMB,
  TRAFFIC_FILL,
  WITHIN,
} from "@/entities/pattern/catalog/error-budget/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded run. */
const PLAY_MS = 4_200;
const PERIOD_MS = PLAY_MS + 2_000;
const STILL_AT_MS = PLAY_MS + 100;

const P0 = 8;
const P1 = 168;
const TOP = 26;
const H = 62;
const MAX = 360;
const N = THUMB.bad.length;
const END_S = N * THUMB.stepS;

/**
 * The card loop: bad requests so far climb over the recorded run toward the dashed budget line,
 * a small step for the quiet outage, a large one for the busy outage, a slope for the partial
 * incident, and turn red past the budget.
 */
export function ErrorBudgetThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const shown = Math.floor(Math.min(1, elapsed / PLAY_MS) * N);
  const x = (s: number) => axisX(s, 0, END_S, P0, P1);
  const y = (v: number) => TOP + H - Math.min(1, v / MAX) * H;
  const values = [0, ...THUMB.bad];
  const over = values.slice(0, shown + 1).some((v) => v > THUMB.budget);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {THUMB.traffic.map(([from, rps], i) => {
            const to = THUMB.traffic[i + 1]?.[0] ?? END_S;
            const h = (rps / 200) * 12;
            return (
              <rect
                key={from}
                x={x(from)}
                y={TOP + H + 18 - h}
                width={x(to) - x(from)}
                height={h}
                fill={TRAFFIC_FILL}
              />
            );
          })}
          <line
            x1={P0}
            x2={P1}
            y1={y(THUMB.budget)}
            y2={y(THUMB.budget)}
            stroke={GUIDE}
            strokeWidth={0.8}
            strokeDasharray="2 2"
          />
          <Label x={P0} y={y(THUMB.budget) - 7} anchor="start" size={8} mono>
            {copy.budgetLine(THUMB.budget.toFixed(0))}
          </Label>
          {values.slice(1, shown + 1).map((v, k) => (
            <line
              key={k}
              x1={x(k * THUMB.stepS)}
              x2={x((k + 1) * THUMB.stepS)}
              y1={y(values[k]!)}
              y2={y(v)}
              stroke={v > THUMB.budget ? OVER : WITHIN}
              strokeWidth={1.6}
            />
          ))}
          {over ? (
            <Label x={P1} y={TOP - 12} anchor="end" size={8} mono weight={700} tone="fail">
              {copy.freezeShort}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
