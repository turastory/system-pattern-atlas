import { COPY } from "@/entities/pattern/catalog/shared-database/copy";
import {
  frameAt,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
  type WireId,
} from "@/entities/pattern/catalog/shared-database/simulation";
import { packetOf, SERVICES, wireTone } from "@/entities/pattern/catalog/shared-database/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const Y = { customer: 22, order: 56, billing: 90 } as const;
const WIRES: Partial<Record<WireId, readonly Point[]>> = {
  "customer-db": [
    [46, 22],
    [104, 46],
  ],
  "order-db": [
    [46, 56],
    [104, 56],
  ],
  "billing-db": [
    [46, 90],
    [104, 66],
  ],
};

/**
 * The card loop: the rename scene of the story at card size. The customer service renames a
 * column of the shared database, and the order and billing services' next queries fail (red).
 */
export function SharedDatabaseThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const frame = frameAt(THUMBNAIL_SCENE, time);
  const packet = packetOf(frame);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {(Object.keys(WIRES) as WireId[]).map((wire) => (
            <Lane key={wire} points={WIRES[wire] ?? []} tone={wireTone(packet, wire)} weight={1} />
          ))}
          {SERVICES.map((service) => (
            <Node
              key={service}
              x={26}
              y={Y[service]}
              w={40}
              h={24}
              radius={6}
              role="service"
              glyph="service"
              glyphScale={0.6}
              tone={frame.tones[service]}
            />
          ))}
          <Node
            x={134}
            y={56}
            w={56}
            h={52}
            radius={8}
            role="store"
            glyph="database"
            glyphScale={0.8}
            tone={frame.tones.customersTable}
          />
          {packet && WIRES[packet.wire] ? (
            <Packet
              points={WIRES[packet.wire]!}
              t={packet.t}
              tone={packet.tone}
              r={3}
              {...(packet.mark ? { mark: packet.mark } : {})}
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
