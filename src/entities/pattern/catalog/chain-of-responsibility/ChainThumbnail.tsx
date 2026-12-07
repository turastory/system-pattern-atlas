import { COPY } from "@/entities/pattern/catalog/chain-of-responsibility/copy";
import {
  ORDER_SAMPLE,
  orderChain,
  orderTrips,
  THUMBNAIL,
} from "@/entities/pattern/catalog/chain-of-responsibility/simulation";
import { tripPosition } from "@/entities/pattern/catalog/chain-of-responsibility/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const TRIPS = orderTrips("authFirst", ORDER_SAMPLE.from + 1, 5);
const NAMES = orderChain("authFirst");
const slotX = (slot: number) => 30 + slot * 36;

/**
 * The card loop: five requests enter a chain of four handlers one after another. The four
 * without a token stop at auth in red; the one with a token passes auth and limit and stops at
 * routes in blue.
 */
export function ChainThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = time / THUMBNAIL.periodMs;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <rect
            x={4}
            y={48}
            width={14}
            height={20}
            rx={2}
            fill={ROLE_FILL.client}
            stroke={INK}
            strokeWidth={0.8}
          />
          {NAMES.map((name, slot) => {
            const stopped = TRIPS.some((trip, index) => {
              const position = tripPosition(index, TRIPS.length, trip.stop, share);
              return position !== undefined && trip.stop === slot && position >= trip.stop;
            });
            return (
              <g key={name}>
                <line
                  x1={slotX(slot) - 8}
                  y1={58}
                  x2={slotX(slot)}
                  y2={58}
                  stroke={WIRE}
                  strokeWidth={0.8}
                />
                <rect
                  x={slotX(slot)}
                  y={44}
                  width={28}
                  height={28}
                  rx={3}
                  fill={ROLE_FILL.gate}
                  stroke={stopped ? INK : WIRE}
                  strokeWidth={stopped ? 1.4 : 0.8}
                />
              </g>
            );
          })}
          {TRIPS.map((trip, index) => {
            const position = tripPosition(index, TRIPS.length, trip.stop, share);
            if (position === undefined) return null;
            const center0 = slotX(0) + 14;
            const x = position < 0 ? 11 + (position + 1) * (center0 - 11) : center0 + position * 36;
            const arrived = position >= trip.stop;
            const color = trip.status === 200 ? toneColor("probe") : toneColor("fail");
            return (
              <circle
                key={index}
                cx={x}
                cy={30}
                r={5}
                fill={arrived ? color : trip.alice ? INK : WIRE}
                stroke={INK}
                strokeWidth={0.6}
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
