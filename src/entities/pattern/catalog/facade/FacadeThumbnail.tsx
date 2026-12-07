import { COPY } from "@/entities/pattern/catalog/facade/copy";
import { CLIENTS, SUBSYSTEMS } from "@/entities/pattern/catalog/facade/recordedRuns";
import { THUMBNAIL } from "@/entities/pattern/catalog/facade/simulation";
import { CHANGE_AT, cellTone, litCount } from "@/entities/pattern/catalog/facade/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Role, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const rowOf = (index: number) => 16 + index * 22;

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
 * The card loop: left, four clients wired to four subsystems; right, the same clients behind one
 * facade. The shipping box (bottom right of each side) changes; on the left every client turns
 * red, on the right only the facade does.
 */
export function FacadeThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const changed = share >= CHANGE_AT;
  const lit = litCount(CLIENTS.length, share);
  const shipping = SUBSYSTEMS.indexOf("shipping");
  const subTone = (index: number): Tone | undefined =>
    changed && index === shipping ? "block" : undefined;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {CLIENTS.map((client, c) =>
            SUBSYSTEMS.map((sub, s) => (
              <line
                key={`${client}-${sub}`}
                x1={26}
                y1={rowOf(c) + 6}
                x2={60}
                y2={rowOf(s) + 6}
                stroke={c < lit ? toneColor("fail") : WIRE}
                strokeWidth={0.6}
              />
            )),
          )}
          {CLIENTS.map((client, index) => (
            <Cell
              key={client}
              x={8}
              y={rowOf(index)}
              w={18}
              role="client"
              tone={cellTone(true, index < lit)}
            />
          ))}
          {SUBSYSTEMS.map((sub, index) => (
            <Cell key={sub} x={60} y={rowOf(index)} w={18} role="service" tone={subTone(index)} />
          ))}
          <line
            x1={88}
            y1={10}
            x2={88}
            y2={100}
            stroke={WIRE}
            strokeWidth={0.6}
            strokeDasharray="2 2"
          />
          {CLIENTS.map((client, index) => (
            <line
              key={client}
              x1={116}
              y1={rowOf(index) + 6}
              x2={126}
              y2={56}
              stroke={WIRE}
              strokeWidth={0.6}
            />
          ))}
          {SUBSYSTEMS.map((sub, index) => (
            <line
              key={sub}
              x1={136}
              y1={56}
              x2={150}
              y2={rowOf(index) + 6}
              stroke={WIRE}
              strokeWidth={0.6}
            />
          ))}
          {CLIENTS.map((client, index) => (
            <Cell
              key={client}
              x={98}
              y={rowOf(index)}
              w={18}
              role="client"
              tone={cellTone(false, index < lit)}
            />
          ))}
          <Cell x={126} y={16} w={10} h={78} role="gate" tone={cellTone(true, lit > 0)} />
          {SUBSYSTEMS.map((sub, index) => (
            <Cell key={sub} x={150} y={rowOf(index)} w={18} role="service" tone={subTone(index)} />
          ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
