import { COPY } from "@/entities/pattern/catalog/law-of-demeter/copy";
import { CLIENTS } from "@/entities/pattern/catalog/law-of-demeter/recordedRuns";
import { THUMBNAIL } from "@/entities/pattern/catalog/law-of-demeter/simulation";
import { CHANGE_AT, cellTone, litCount } from "@/entities/pattern/catalog/law-of-demeter/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Role, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const rowOf = (index: number) => 12 + index * 19;
const MID = 56;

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

/** Order, Customer and Address in a row starting at `x`; Address splits in two once `split`. */
function Objects({
  x,
  split,
  customer,
}: {
  readonly x: number;
  readonly split: boolean;
  readonly customer?: Tone;
}) {
  return (
    <g>
      <line x1={x + 10} y1={MID} x2={x + 18} y2={MID} stroke={WIRE} strokeWidth={0.6} />
      <line x1={x + 28} y1={MID} x2={x + 36} y2={MID} stroke={WIRE} strokeWidth={0.6} />
      <Cell x={x} y={MID - 12} w={10} h={24} role="gate" />
      <Cell x={x + 18} y={MID - 12} w={10} h={24} role="service" tone={customer} />
      {split ? (
        <g>
          <Cell x={x + 36} y={MID - 14} w={12} h={12} role="store" tone="block" />
          <Cell x={x + 36} y={MID + 2} w={12} h={12} role="store" tone="block" />
        </g>
      ) : (
        <Cell x={x + 36} y={MID - 12} w={12} h={24} role="store" />
      )}
    </g>
  );
}

/**
 * The card loop: left, five clients reaching through Order and Customer to the Address; right,
 * the same clients talking to Order only. The Address splits; on the left every client turns
 * red, on the right only Customer does.
 */
export function LawOfDemeterThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const split = share >= CHANGE_AT;
  const lit = litCount(CLIENTS.length, share);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {CLIENTS.map((client, index) => (
            <line
              key={client.name}
              x1={22}
              y1={rowOf(index) + 6}
              x2={78}
              y2={split ? MID + (client.uses === "shipping" ? -8 : 8) : MID}
              stroke={index < lit ? toneColor("fail") : WIRE}
              strokeWidth={0.6}
            />
          ))}
          <Objects x={36} split={split} />
          {CLIENTS.map((client, index) => (
            <Cell
              key={client.name}
              x={6}
              y={rowOf(index)}
              w={16}
              role="client"
              tone={cellTone(true, index < lit)}
            />
          ))}
          <line
            x1={90}
            y1={8}
            x2={90}
            y2={104}
            stroke={WIRE}
            strokeWidth={0.6}
            strokeDasharray="2 2"
          />
          {CLIENTS.map((client, index) => (
            <line
              key={client.name}
              x1={112}
              y1={rowOf(index) + 6}
              x2={122}
              y2={MID}
              stroke={WIRE}
              strokeWidth={0.6}
            />
          ))}
          {CLIENTS.map((client, index) => (
            <Cell
              key={client.name}
              x={96}
              y={rowOf(index)}
              w={16}
              role="client"
              tone={cellTone(false, index < lit)}
            />
          ))}
          <Objects x={122} split={split} customer={cellTone(true, lit > 0)} />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
