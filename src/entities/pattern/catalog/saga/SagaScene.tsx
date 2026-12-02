import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/saga/copy";
import {
  runScenario,
  SERVICES,
  stateAt,
  type Actor,
  type Service,
  type SimulationParams,
} from "@/entities/pattern/catalog/saga/simulation";
import {
  ENDING_TONE,
  endingOf,
  messagesOf,
  orderTone,
  readerView,
  SERVICE_GLYPH,
  SERVICE_ROLE,
  serviceTone,
  stepsOf,
  stockDrift,
  travelled,
  type Message,
} from "@/entities/pattern/catalog/saga/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 248;
const COORDINATOR: Point = [176, 30];
const SERVICE_X: Record<Service, number> = {
  order: 44,
  inventory: 132,
  payment: 220,
  shipping: 308,
};
const SERVICE_Y = 104;
const W = 70;
const H = 44;
const DOT_Y = 186;
const DOT_GAP = 11;
/** Share of the way a lost reply gets before it drops. */
const LOST_AT = 0.5;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

const isService = (actor: Actor): actor is Service =>
  (SERVICES as readonly string[]).includes(actor);

/** Coordinator to a service. */
const command = (service: Service): readonly Point[] => [
  [COORDINATOR[0], COORDINATOR[1] + 19],
  [SERVICE_X[service], SERVICE_Y - H / 2],
];

/** Choreography: a service to the next one (above the row's centre) or back (below it). */
const hop = (from: Service, to: Service): readonly Point[] => {
  const forward = SERVICES.indexOf(to) > SERVICES.indexOf(from);
  const y = forward ? SERVICE_Y - 7 : SERVICE_Y + 7;
  const sign = forward ? 1 : -1;
  return [
    [SERVICE_X[from] + (sign * W) / 2, y],
    [SERVICE_X[to] - (sign * W) / 2, y],
  ];
};

function pathOf(message: Message): readonly Point[] | null {
  if (message.self) return null;
  if (isService(message.from) && isService(message.to)) return hop(message.from, message.to);
  if (isService(message.to)) return command(message.to);
  if (isService(message.from)) return [...command(message.from)].toReversed();
  return null;
}

/**
 * One fixed run of the saga model, looping like a card thumbnail: no controls. The coordinator
 * (orchestrator, or the client in choreography) sits above the four services; each service's
 * value and its steps as dots sit under it. The reader's view of the order is at the top left.
 */
export function SagaScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const { trace, messages, steps } = useMemo(() => {
    const run = runScenario(params);
    return { trace: run, messages: messagesOf(run), steps: stepsOf(run) };
  }, [params]);
  const time = useLoopTime(trace.endsAt + HOLD_MS, trace.endsAt + 1);
  const ended = time >= trace.endsAt;
  const orchestrated = params.coordination === "orchestration";
  const { state } = stateAt(trace, time);
  const reader = readerView(trace, time);
  const ending = endingOf(trace);

  const flying = messages.filter((message) => time >= message.sentAt && time < message.arrivesAt);
  const lanes: { key: string; points: readonly Point[] }[] = [];
  for (const service of SERVICES) {
    if (orchestrated || service === "order") {
      lanes.push({ key: `cmd-${service}`, points: command(service) });
    }
  }
  if (!orchestrated) {
    for (const [index, service] of SERVICES.entries()) {
      const nextService = SERVICES[index + 1];
      if (!nextService) continue;
      lanes.push({ key: `fwd-${service}`, points: hop(service, nextService) });
      lanes.push({ key: `back-${service}`, points: hop(nextService, service) });
    }
  }
  const laneTone = (points: readonly Point[]): Tone => {
    const busy = flying.find((message) => {
      const path = pathOf(message);
      if (!path) return false;
      const reversed = [...path].toReversed();
      const same = (a: readonly Point[]) =>
        a.length === points.length &&
        a.every((point, i) => point[0] === points[i]?.[0] && point[1] === points[i]?.[1]);
      return same(path) || same(reversed);
    });
    return busy ? busy.tone : "idle";
  };

  const drift = stockDrift(state);
  const net = state.payment.charged - state.payment.refunded;
  const values: Record<Service, { value: string; tone: Tone; sub?: string; subTone?: Tone }> = {
    order: { value: state.order === "none" ? "-" : state.order, tone: orderTone(state.order) },
    inventory: {
      value: `${state.stock.available}`,
      tone: drift === 0 ? "on" : "fail",
      ...(state.stock.holds.length > 0 ? { sub: copy.held(state.stock.holds.length) } : {}),
    },
    payment: {
      value: `${net}`,
      tone: net < 0 ? "fail" : net > 0 ? "on" : state.payment.refunded > 0 ? "block" : "idle",
      ...(state.payment.refunded > 0
        ? {
            sub: copy.refunded(state.payment.refunded),
            subTone: state.payment.refunded > state.payment.charged ? "fail" : "block",
          }
        : {}),
    },
    shipping: { value: state.shipped ? copy.shipped : "-", tone: state.shipped ? "on" : "idle" },
  };

  const last = steps.filter((step) => step.at <= time).at(-1);
  const caption = last
    ? last.kind === "other"
      ? copy.otherStep
      : [last.action ?? "", last.lost ? copy.lost : copy.stepSuffix[last.kind]]
          .filter(Boolean)
          .join(" ")
    : null;
  const readerTone: Tone =
    reader === null
      ? "idle"
      : reader.order === "PENDING"
        ? "probe"
        : ended && trace.outcome.reader === "dirty-read"
          ? "fail"
          : orderTone(reader.order);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.endings[ending]}>
      {lanes.map((lane) => (
        <Lane
          key={lane.key}
          points={lane.points}
          tone={laneTone(lane.points)}
          weight={1.3}
          arrow={false}
        />
      ))}
      {messages.map((message) => {
        if (time < message.sentAt) return null;
        const path = pathOf(message);
        if (!path) return null;
        const share = travelled(message, time);
        if (message.lost) {
          if (share < LOST_AT) {
            return <Packet key={message.id} points={path} t={share} tone="on" r={4} />;
          }
          return time < message.arrivesAt + 400 ? (
            <Packet key={message.id} points={path} t={LOST_AT} tone="fail" r={5} mark="x" />
          ) : null;
        }
        return share < 1 ? (
          <Packet key={message.id} points={path} t={share} tone={message.tone} r={4} />
        ) : null;
      })}
      <Node
        x={COORDINATOR[0]}
        y={COORDINATOR[1]}
        w={108}
        h={38}
        radius={8}
        role={orchestrated ? "gate" : "client"}
        glyph={orchestrated ? "worker" : "client"}
        glyphScale={0.7}
        label={orchestrated ? copy.orchestrator : copy.client}
        fontSize={11}
      />
      {SERVICES.map((service) => {
        const tone = serviceTone(steps, service, time);
        const value = values[service];
        const dots = steps.filter((step) => step.service === service && step.kind !== "other");
        const x0 = SERVICE_X[service] - ((dots.length - 1) * DOT_GAP) / 2;
        return (
          <g key={service}>
            <Node
              x={SERVICE_X[service]}
              y={SERVICE_Y}
              w={W}
              h={H}
              radius={8}
              role={SERVICE_ROLE[service]}
              glyph={SERVICE_GLYPH[service]}
              glyphScale={SERVICE_GLYPH[service] === "service" ? 0.6 : 0.75}
              label={copy.services[service]}
              fontSize={11}
              {...(tone ? { tone } : {})}
            />
            <Label x={SERVICE_X[service]} y={140} size={9}>
              {copy.values[service]}
            </Label>
            <Label
              x={SERVICE_X[service]}
              y={156}
              size={12}
              weight={700}
              tone={value.tone}
              mono={service === "order"}
            >
              {value.value}
            </Label>
            {value.sub ? (
              <Label x={SERVICE_X[service]} y={170} size={9} tone={value.subTone ?? "idle"}>
                {value.sub}
              </Label>
            ) : null}
            {dots.map((step, index) => (
              <circle
                key={step.n}
                cx={x0 + index * DOT_GAP}
                cy={DOT_Y}
                r={4}
                fill={time >= step.at ? toneColor(step.tone) : "none"}
                stroke={toneColor(time >= step.at ? step.tone : "idle")}
                strokeWidth={1}
              />
            ))}
          </g>
        );
      })}

      <Label x={10} y={18} anchor="start" size={9}>
        {copy.readerSaw}
      </Label>
      <Label x={10} y={34} anchor="start" size={11} weight={700} tone={readerTone} mono>
        {reader === null ? "-" : reader.order === "none" ? "-" : reader.order}
      </Label>
      <Label x={342} y={18} anchor="end" size={9} mono>
        {copy.sagaStatus}
      </Label>
      <Label x={342} y={34} anchor="end" size={11} weight={650} tone="on" mono>
        {state.saga.status}
      </Label>

      {ended ? (
        <Label x={342} y={234} anchor="end" size={12} weight={700} tone={ENDING_TONE[ending]}>
          {copy.endings[ending]}
        </Label>
      ) : caption ? (
        <Label x={342} y={234} anchor="end" size={11} tone="on" mono>
          {caption}
        </Label>
      ) : null}
    </Diagram>
  );
}
