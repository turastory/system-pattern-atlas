import { COPY } from "@/entities/pattern/catalog/microservices/copy";
import {
  legsOf,
  THUMBNAIL_ORDERS,
  type Part,
} from "@/entities/pattern/catalog/microservices/simulation";
import { legMomentAt, legTone } from "@/entities/pattern/catalog/microservices/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card builds its legs once. */
const LEGS = THUMBNAIL_ORDERS.flatMap((id) => legsOf(id, { compensate: true }));
const LEG_MS = 260;
const LENGTH = LEGS.length * LEG_MS;
const HOLD_MS = 1_400;
const AT: Record<Part, Point> = { order: [34, 56], inventory: [138, 28], payment: [138, 84] };

/**
 * The card loop: orders 1 to 5 go from the order service to inventory and then to payment.
 * Order 5's charge comes back declined, and the order sends a release back to inventory.
 */
export function MicroservicesThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + HOLD_MS, LENGTH - LEG_MS * 1.5);
  const moment = legMomentAt(LEGS.length, LEG_MS, Math.min(time, LENGTH));
  const leg = moment.current ? LEGS[moment.current.index] : undefined;
  const declined = leg?.kind === "declined" || leg?.kind === "release";
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <Lane points={[AT.order, AT.inventory]} tone="idle" weight={1} arrow={false} />
          <Lane points={[AT.order, AT.payment]} tone="idle" weight={1} arrow={false} />
          <Node
            x={AT.order[0]}
            y={AT.order[1]}
            w={44}
            h={36}
            role="client"
            glyph="service"
            glyphScale={0.8}
            radius={7}
          />
          <Node
            x={AT.inventory[0]}
            y={AT.inventory[1]}
            w={44}
            h={36}
            role="service"
            glyph="database"
            glyphScale={0.7}
            radius={7}
            tone={leg?.kind === "release" ? "block" : undefined}
          />
          <Node
            x={AT.payment[0]}
            y={AT.payment[1]}
            w={44}
            h={36}
            role="service"
            glyph="database"
            glyphScale={0.7}
            radius={7}
            tone={declined && leg?.kind === "declined" ? "fail" : undefined}
          />
          {leg && moment.current ? (
            <Packet
              points={[AT[leg.from], AT[leg.to]]}
              t={moment.current.t}
              tone={legTone(leg)}
              r={4.5}
              mark={leg.kind === "declined" ? "x" : undefined}
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
