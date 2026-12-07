import { COPY } from "@/entities/pattern/catalog/strategy/copy";
import { SWITCH_FUNCS } from "@/entities/pattern/catalog/strategy/recordedRuns";
import { THUMBNAIL } from "@/entities/pattern/catalog/strategy/simulation";
import { CHANGE_AT, editTone, litCount } from "@/entities/pattern/catalog/strategy/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Role, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const rowOf = (index: number) => 12 + index * 32;

function Cell(props: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h?: number;
  readonly role: Role;
  readonly tone?: Tone;
}) {
  const { x, y, w, h = 12, role, tone } = props;
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={2}
      fill={tone ? toneColor(tone) : ROLE_FILL[role]}
      fillOpacity={tone ? 0.3 : 1}
      stroke={tone ? toneColor(tone) : INK}
      strokeWidth={0.8}
    />
  );
}

/**
 * The card loop: left, three functions that switch on the policy name, each with two case bars;
 * right, a Policy interface with two policy types. The exponential policy arrives: on the left
 * each function gains a red case bar; on the right one blue type joins and the interface's
 * registry gets one red mark.
 */
export function StrategyThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const arrived = share >= CHANGE_AT;
  const lit = litCount(SWITCH_FUNCS.length, share);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {SWITCH_FUNCS.map((name, index) => {
            const y = rowOf(index);
            const on = index < lit;
            return (
              <g key={name}>
                <Cell x={8} y={y} w={72} h={24} role="worker" tone={on ? "block" : undefined} />
                <Cell x={13} y={y + 4} w={20} h={6} role="service" />
                <Cell x={36} y={y + 4} w={20} h={6} role="service" />
                {on ? <Cell x={59} y={y + 4} w={17} h={6} role="service" tone="fail" /> : null}
                <Cell x={13} y={y + 14} w={60} h={5} role="worker" />
              </g>
            );
          })}
          <line
            x1={88}
            y1={8}
            x2={88}
            y2={104}
            stroke={WIRE}
            strokeWidth={0.6}
            strokeDasharray="2 2"
          />
          {[0, 1, 2].map((index) =>
            index < 2 || arrived ? (
              <line
                key={index}
                x1={120}
                y1={56}
                x2={134}
                y2={rowOf(index) + 12}
                stroke={index === 2 ? toneColor("probe") : WIRE}
                strokeWidth={0.6}
              />
            ) : null,
          )}
          <Cell x={98} y={44} w={22} h={24} role="gate" />
          {arrived ? (
            <Cell x={101} y={58} w={16} h={5} role="gate" tone={editTone(true, lit > 0)} />
          ) : null}
          <Cell x={134} y={rowOf(0)} w={34} h={24} role="service" />
          <Cell x={134} y={rowOf(1)} w={34} h={24} role="service" />
          {arrived ? (
            <Cell x={134} y={rowOf(2)} w={34} h={24} role="service" tone={editTone(false, true)} />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
