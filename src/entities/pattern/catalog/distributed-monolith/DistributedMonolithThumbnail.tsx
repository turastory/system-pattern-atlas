import { COPY } from "@/entities/pattern/catalog/distributed-monolith/copy";
import {
  DOWNSTREAM,
  frameAt,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/distributed-monolith/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const Y = { payment: 16, inventory: 42, shipping: 68, notify: 94 } as const;

/**
 * The card loop: the lockstep scene of the story at card size. Payment changes a field of the
 * shared model, every service turns amber, then all five deploy together (blue) and move to v2.
 */
export function DistributedMonolithThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const frame = frameAt(THUMBNAIL_SCENE, time);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {DOWNSTREAM.map((service) => (
            <Lane
              key={service}
              points={[
                [46, 56],
                [96, Y[service]],
              ]}
              weight={1}
            />
          ))}
          <Node
            x={26}
            y={56}
            w={40}
            h={28}
            radius={6}
            role="service"
            glyph="service"
            glyphScale={0.6}
            tone={frame.tones.order}
          />
          {DOWNSTREAM.map((service) => (
            <Node
              key={service}
              x={116}
              y={Y[service]}
              w={40}
              h={20}
              radius={5}
              role="service"
              glyph="service"
              glyphScale={0.5}
              tone={frame.tones[service]}
            />
          ))}
          {DOWNSTREAM.map((service) => (
            <Label key={service} x={142} y={Y[service]} anchor="start" size={9} tone="on" mono>
              {frame.versions[service] ?? ""}
            </Label>
          ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
