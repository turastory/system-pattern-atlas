import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/compensating-transaction/copy";
import {
  captionAt,
  runScenario,
  stateAt,
  type Message,
  type Service,
  type SimulationParams,
} from "@/entities/pattern/catalog/compensating-transaction/simulation";
import {
  captionText,
  ENDING_TONE,
  flyingAt,
  logCells,
  messageTone,
  serviceValue,
  servicesOf,
  travelled,
} from "@/entities/pattern/catalog/compensating-transaction/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip } from "@/shared/sim/logstrip";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 248;
const COORDINATOR: Point = [176, 32];
const SERVICE_Y = 108;
const W = 70;
const H = 40;
const LOG = { x: 16, y: 194, w: 320, h: 18, slots: 12 } as const;
/** Share of the way a lost message gets before it drops. */
const LOST_AT = 0.5;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

const xsFor = (count: number): readonly number[] =>
  count === 3 ? [64, 176, 288] : [44, 132, 220, 308];

/**
 * One fixed run of the compensation model, looping with no controls: the workflow on top sends
 * steps and compensations to the services below, each service shows its booking and refunds,
 * and the progress log along the bottom grows with every step and compensation.
 */
export function CompensatingTransactionScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const trace = useMemo(() => runScenario(params), [params]);
  const time = useLoopTime(trace.endsAt + HOLD_MS, trace.endsAt + 1);
  const ended = time >= trace.endsAt;
  const state = stateAt(trace, time);
  const services = servicesOf(params);
  const xs = xsFor(services.length);
  const xOf = (service: Service) => xs[services.indexOf(service)] ?? 0;
  const lane = (service: Service): readonly Point[] => [
    [COORDINATOR[0], COORDINATOR[1] + 18],
    [xOf(service), SERVICE_Y - H / 2],
  ];
  const flying = flyingAt(trace, time);
  const pathOf = (message: Message) =>
    message.direction === "out" ? lane(message.service) : [...lane(message.service)].toReversed();
  const caption = captionAt(trace, time);
  const line = caption ? captionText(caption, copy) : null;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.endings[trace.ending]}>
      {services.map((service) => {
        const busy = flying.find((message) => message.service === service);
        return (
          <Lane
            key={service}
            points={lane(service)}
            tone={busy ? messageTone(busy) : "idle"}
            weight={1.3}
            arrow={false}
          />
        );
      })}
      {flying.map((message) => {
        const path = pathOf(message);
        const share = travelled(message, time);
        if (message.lost) {
          return share < LOST_AT ? (
            <Packet key={message.id} points={path} t={share} tone={messageTone(message)} r={4} />
          ) : (
            <Packet key={message.id} points={path} t={LOST_AT} tone="fail" r={5} mark="x" />
          );
        }
        return (
          <Packet key={message.id} points={path} t={share} tone={messageTone(message)} r={4} />
        );
      })}
      <Node
        x={COORDINATOR[0]}
        y={COORDINATOR[1]}
        w={128}
        h={36}
        radius={8}
        role="gate"
        glyph="worker"
        glyphScale={0.65}
        label={copy.coordinator}
        fontSize={11}
        {...(state.coordinator === "down" ? { tone: "fail" as const } : {})}
      />
      <Label
        x={342}
        y={14}
        anchor="end"
        size={10}
        mono
        tone={
          state.coordinator === "down"
            ? "fail"
            : state.coordinator === "compensating"
              ? "block"
              : "on"
        }
      >
        {copy.coordinatorState[state.coordinator]}
      </Label>

      {services.map((service) => {
        const value = serviceValue(state, service, copy);
        const refused =
          service === "car" && state.log.some((e) => e.step === "car" && e.status === "failed");
        return (
          <g key={service}>
            <Node
              x={xOf(service)}
              y={SERVICE_Y}
              w={W}
              h={H}
              radius={8}
              role={service === "mail" ? "queue" : "service"}
              glyph={service === "mail" ? "queue" : "service"}
              glyphScale={0.55}
              label={copy.services[service]}
              fontSize={11}
              {...(refused ? { tone: "fail" as const } : {})}
            />
            <Label x={xOf(service)} y={146} size={12} weight={700} tone={value.tone} mono>
              {value.value}
            </Label>
            {value.sub ? (
              <Label x={xOf(service)} y={162} size={9} tone={value.subTone ?? "idle"} mono>
                {value.sub}
              </Label>
            ) : null}
          </g>
        );
      })}

      <Label x={LOG.x} y={LOG.y - 10} anchor="start" size={9}>
        {copy.log}
      </Label>
      <LogStrip
        x={LOG.x}
        y={LOG.y}
        w={LOG.w}
        h={LOG.h}
        slots={LOG.slots}
        cells={logCells(state, copy.short)}
        textSize={10}
      />

      {ended ? (
        <Label x={342} y={234} anchor="end" size={12} weight={700} tone={ENDING_TONE[trace.ending]}>
          {copy.endings[trace.ending]}
        </Label>
      ) : line ? (
        <Label x={342} y={234} anchor="end" size={11} tone={line.tone}>
          {line.text}
        </Label>
      ) : null}
    </Diagram>
  );
}
