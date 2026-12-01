import { COPY } from "@/entities/pattern/catalog/saga/copy";
import {
  runScenario,
  SERVICES,
  THUMBNAIL_SCENARIO,
  type Service,
} from "@/entities/pattern/catalog/saga/simulation";
import {
  messagesOf,
  SERVICE_GLYPH,
  SERVICE_ROLE,
  serviceTone,
  stepsOf,
  travelled,
} from "@/entities/pattern/catalog/saga/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card computes its trace once. */
const [PARAMS] = THUMBNAIL_SCENARIO.runs;
const TRACE = runScenario(PARAMS);
const MESSAGES = messagesOf(TRACE);
const STEPS = stepsOf(TRACE);

/** The detail stage's wide layout, scaled down: the orchestrator above four services. */
const ORCHESTRATOR: Point = [88, 22];
const SERVICE_X: Record<Service, number> = {
  order: 24,
  inventory: 66,
  payment: 110,
  shipping: 152,
};
const SERVICE_Y = 64;
const W = 32;
const H = 24;
const lane = (service: Service): readonly Point[] => [
  [ORCHESTRATOR[0], ORCHESTRATOR[1] + H / 2],
  [SERVICE_X[service], SERVICE_Y - H / 2],
];
/** Each service's steps as dots under it, in the order they ran there. */
const DOT_Y = 92;
const DOT_GAP = 8;

/**
 * The card loop: the same model and stage helpers as the detail simulation. createOrder,
 * reserveStock and chargePayment commit (ink dots, left to right), shipOrder refuses (red), and
 * the compensations run back right to left (amber dots).
 */
export function SagaThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const flying = MESSAGES.filter((message) => time >= message.sentAt && time < message.arrivesAt);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {SERVICES.map((service) => {
            const busy = flying.find(
              (message) => message.to === service || message.from === service,
            );
            return (
              <Lane
                key={service}
                points={lane(service)}
                tone={busy ? busy.tone : "idle"}
                weight={1}
                arrow={false}
              />
            );
          })}
          {flying.map((message) => {
            const service = (SERVICES as readonly string[]).includes(message.to)
              ? (message.to as Service)
              : (message.from as Service);
            if (!SERVICES.includes(service)) return null;
            const points = message.to === service ? lane(service) : [...lane(service)].toReversed();
            return (
              <Packet
                key={message.id}
                points={points}
                t={travelled(message, time)}
                tone={message.tone}
                r={2.6}
              />
            );
          })}
          <Node
            x={ORCHESTRATOR[0]}
            y={ORCHESTRATOR[1]}
            w={36}
            h={H}
            radius={6}
            role="gate"
            glyph="worker"
            glyphScale={0.6}
          />
          {SERVICES.map((service) => {
            const tone = serviceTone(STEPS, service, time);
            const dots = STEPS.filter((step) => step.service === service && step.kind !== "other");
            const x0 = SERVICE_X[service] - ((dots.length - 1) * DOT_GAP) / 2;
            return (
              <g key={service}>
                <Node
                  x={SERVICE_X[service]}
                  y={SERVICE_Y}
                  w={W}
                  h={H}
                  radius={6}
                  role={SERVICE_ROLE[service]}
                  glyph={SERVICE_GLYPH[service]}
                  glyphScale={0.6}
                  {...(tone ? { tone } : {})}
                />
                {dots.map((step, index) => (
                  <circle
                    key={step.n}
                    cx={x0 + index * DOT_GAP}
                    cy={DOT_Y}
                    r={3}
                    fill={time >= step.at ? toneColor(step.tone) : "none"}
                    stroke={toneColor(time >= step.at ? step.tone : "idle")}
                    strokeWidth={1}
                  />
                ))}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
