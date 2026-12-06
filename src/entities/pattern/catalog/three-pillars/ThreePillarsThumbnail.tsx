import { COPY } from "@/entities/pattern/catalog/three-pillars/copy";
import {
  ERROR,
  IDLE,
  INCIDENT,
  linePoints,
  LINKED,
  scaleX,
  THUMB_INCIDENT,
  THUMB_P99,
  THUMB_TIMING,
} from "@/entities/pattern/catalog/three-pillars/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const X0 = 50;
const X1 = 168;
const T1 = 100;
const BOX = { x0: X0, x1: X1, y0: 10, y1: 34, t0: 0, t1: T1, vMax: 0.5 };
/** One log tick every 4 s; ticks inside the incident are errors. */
const TICKS = Array.from({ length: 23 }, (_, i) => 6 + i * 4);
/** The exemplar's moment and its four spans as [start, end] shares of the trace lane. */
const LINK_T = 50;
const SPANS = [
  [0, 1],
  [0.03, 0.99],
  [0.06, 0.97],
  [0.09, 0.96],
] as const;

/**
 * The card loop: the shop's p99 jumps inside the incident band, red error ticks appear in the log
 * lane, a four-span trace grows, and a link line joins the three at the exemplar's moment.
 */
export function ThreePillarsThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMB_TIMING.periodMs, THUMB_TIMING.stillAtMs);
  const draw = Math.min(1, elapsed / THUMB_TIMING.drawMs);
  const until = draw * T1;
  const isLinked = elapsed >= THUMB_TIMING.drawMs;
  const bx0 = scaleX(THUMB_INCIDENT[0], 0, T1, X0, X1);
  const bx1 = scaleX(THUMB_INCIDENT[1], 0, T1, X0, X1);
  const lx = scaleX(LINK_T, 0, T1, X0, X1);
  const isIncident = (t: number) => t >= THUMB_INCIDENT[0] && t < THUMB_INCIDENT[1];
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <rect x={bx0} y={6} width={bx1 - bx0} height={58} fill={INCIDENT} />
          {copy.thumbLanes.map((lane, i) => (
            <Label key={lane} x={6} y={[22, 54, 86][i]!} anchor="start" size={7.5} mono tone="on">
              {lane}
            </Label>
          ))}
          <polyline
            points={linePoints(THUMB_P99, until, BOX)}
            fill="none"
            stroke={INK}
            strokeWidth={1.3}
          />
          {TICKS.filter((t) => t <= until).map((t) => (
            <rect
              key={t}
              x={scaleX(t, 0, T1, X0, X1) - 1}
              y={48}
              width={2.4}
              height={12}
              fill={isIncident(t) ? ERROR : IDLE}
            />
          ))}
          {SPANS.map(([a, b], i) => {
            const w = (b - a) * (X1 - X0) * draw;
            return (
              <rect
                key={i}
                x={X0 + a * (X1 - X0)}
                y={74 + i * 7}
                width={w}
                height={5}
                fill={i === SPANS.length - 1 ? ERROR : IDLE}
              />
            );
          })}
          {isLinked ? (
            <g>
              <line x1={lx} x2={lx} y1={14} y2={102} stroke={LINKED} strokeWidth={1.2} />
              <circle
                cx={lx}
                cy={BOX.y1 - (0.485 / 0.5) * (BOX.y1 - BOX.y0)}
                r={2.6}
                fill={LINKED}
              />
            </g>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
