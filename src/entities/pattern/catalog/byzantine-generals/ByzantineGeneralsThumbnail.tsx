import { COPY } from "@/entities/pattern/catalog/byzantine-generals/copy";
import {
  om1Run,
  shownAt,
  THUMBNAIL,
} from "@/entities/pattern/catalog/byzantine-generals/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, PAPER, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = om1Run(3, 2);
const POS = [
  { x: 88, y: 20 },
  { x: 36, y: 80 },
  { x: 140, y: 80 },
] as const;
const R = 12;
/** A message line starts and ends this far from a general's centre, outside the circle. */
const RIM = R + 2;

/**
 * The card loop: the loyal commander sends attack, the traitorous lieutenant 2 reports retreat,
 * and lieutenant 1 ends on retreat.
 */
export function ByzantineGeneralsThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const shown = shownAt(RUN, share);
  const done = share >= 1;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {RUN.sent.slice(0, shown).map((s, i) => {
            const a = POS[s.from as 0 | 1 | 2];
            const b = POS[s.to as 0 | 1 | 2];
            const dy = s.round === 2 ? (s.from < s.to ? -5 : 5) : 0;
            const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
            const ux = ((b.x - a.x) / len) * RIM;
            const uy = ((b.y - a.y) / len) * RIM;
            return (
              <line
                key={i}
                x1={a.x + ux}
                y1={a.y + dy + uy}
                x2={b.x - ux}
                y2={b.y + dy - uy}
                stroke={s.lie ? toneColor("fail") : s.order === "attack" ? toneColor("on") : GRID}
                strokeWidth={s.lie ? 2 : 1.5}
                strokeDasharray={s.round === 2 ? "3 2" : undefined}
              />
            );
          })}
          {POS.map((p, i) => (
            <g key={i}>
              <circle
                cx={p.x}
                cy={p.y}
                r={R}
                fill={PAPER}
                stroke={i === RUN.traitor ? toneColor("fail") : INK}
                strokeWidth={1.5}
              />
              <Label
                x={p.x}
                y={p.y + 3.5}
                size={9}
                weight={700}
                tone={i === RUN.traitor ? "fail" : "on"}
              >
                {i === 0 ? "C" : `L${i}`}
              </Label>
            </g>
          ))}
          {done ? (
            <Label x={36} y={104} size={9} weight={700} tone="fail">
              {copy.order[RUN.obeys.get(1) ?? "retreat"]}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
