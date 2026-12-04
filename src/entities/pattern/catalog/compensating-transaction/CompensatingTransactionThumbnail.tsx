import { COPY } from "@/entities/pattern/catalog/compensating-transaction/copy";
import {
  runScenario,
  stateAt,
  THUMBNAIL_SCENARIO,
  type Service,
} from "@/entities/pattern/catalog/compensating-transaction/simulation";
import {
  flyingAt,
  logCells,
  messageTone,
  serviceValue,
  servicesOf,
  travelled,
} from "@/entities/pattern/catalog/compensating-transaction/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card computes its trace once. */
const TRACE = runScenario(THUMBNAIL_SCENARIO.params);
const SERVICES = servicesOf(THUMBNAIL_SCENARIO.params);
const COORDINATOR: Point = [88, 18];
const X: Record<Service, number> = { flight: 36, hotel: 88, car: 140, mail: 0 };
const SERVICE_Y = 56;
const lane = (service: Service): readonly Point[] => [
  [COORDINATOR[0], COORDINATOR[1] + 11],
  [X[service], SERVICE_Y - 11],
];

/**
 * The card loop: the detail scenes' layout scaled down. The flight and the hotel are booked, the
 * car refuses (red), the hotel cancellation fails once and is retried, then the flight is
 * cancelled. A bar under each service turns amber when it is cancelled, and the progress log
 * fills along the bottom.
 */
export function CompensatingTransactionThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const state = stateAt(TRACE, time);
  const flying = flyingAt(TRACE, time);
  const carRefused = state.log.some((entry) => entry.step === "car" && entry.status === "failed");
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {SERVICES.map((service) => {
            const busy = flying.find((message) => message.service === service);
            return (
              <Lane
                key={service}
                points={lane(service)}
                tone={busy ? messageTone(busy) : "idle"}
                weight={1}
                arrow={false}
              />
            );
          })}
          {flying.map((message) => {
            const points =
              message.direction === "out"
                ? lane(message.service)
                : [...lane(message.service)].toReversed();
            return (
              <Packet
                key={message.id}
                points={points}
                t={travelled(message, time)}
                tone={messageTone(message)}
                r={2.6}
              />
            );
          })}
          <Node
            x={COORDINATOR[0]}
            y={COORDINATOR[1]}
            w={40}
            h={22}
            radius={6}
            role="gate"
            glyph="worker"
            glyphScale={0.55}
          />
          {SERVICES.map((service) => {
            const value = serviceValue(state, service, copy);
            return (
              <g key={service}>
                <Node
                  x={X[service]}
                  y={SERVICE_Y}
                  w={34}
                  h={22}
                  radius={6}
                  role="service"
                  glyph="service"
                  glyphScale={0.5}
                  {...(service === "car" && carRefused ? { tone: "fail" as const } : {})}
                />
                <rect
                  x={X[service] - 14}
                  y={72}
                  width={28}
                  height={4}
                  rx={2}
                  fill={toneColor(value.tone)}
                />
              </g>
            );
          })}
          {logCells(state, copy.short).map((cell, index) => (
            <rect
              key={index}
              x={12 + index * 19}
              y={90}
              width={17}
              height={10}
              rx={2}
              fill={cell.dashed ? "none" : toneColor(cell.tone)}
              stroke={toneColor(cell.tone)}
              strokeDasharray={cell.dashed ? "2 1.5" : undefined}
              opacity={cell.tone === "on" && !cell.dashed ? 0.5 : 1}
            />
          ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
