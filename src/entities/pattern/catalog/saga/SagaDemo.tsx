import { useMemo, useRef, useState } from "react";

import { COPY, type StageCopy } from "@/entities/pattern/catalog/saga/copy";
import {
  CONFIG_NAMES,
  DEFAULT_PARAMS,
  FAIL_POINTS,
  runScenario,
  SERVICES,
  stateAt,
  type Actor,
  type FailPoint,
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
  type Ending,
  type Message,
  type Step,
} from "@/entities/pattern/catalog/saga/stage";
import { ORDER_SAGA } from "@/snippets/saga/saga";
import { useLocale } from "@/shared/i18n/locale";
import {
  Diagram,
  Label,
  Lane,
  LoopMark,
  Node,
  Packet,
  StepBadge,
  ValueLabel,
} from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import {
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  RangeControl,
  SwitchControl,
} from "@/shared/sim/panel";
import { toneColor, type Tone } from "@/shared/sim/palette";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** Time the stage keeps showing the end of a run before the clock stops. */
const END_PAUSE_MS = 800;
/**
 * A lost reply is drawn dropping at this share of the way back. The narrow stage's replies run
 * up a trunk the services share, so the drop stays on the service's own branch.
 */
const LOST_AT = { wide: 0.55, narrow: 0.12 } as const;
/** How long a lane stays lit after the reader reads. */
const READ_FLASH_MS = 400;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface ValueSpot {
  readonly x: number;
  readonly y: number;
  readonly anchor: "start" | "middle";
  readonly size: number;
}

/** Positions for one diagram size. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  readonly glyph: number;
  readonly coordinator: Box;
  readonly reader: Box;
  /** The other order's node; the narrow stage leaves it out. */
  readonly other: Box | null;
  readonly services: Record<Service, Box>;
  readonly caption: number;
  readonly values: Record<Service, ValueSpot>;
  readonly statusValue: ValueSpot | null;
  readonly readerValue: ValueSpot;
  readonly steps: {
    readonly badgeDx: number;
    readonly labelDx: number;
    readonly dy: number;
    readonly r: number;
    readonly text: number;
    /** Where a service's list starts: a fixed top (wide) or centred on the row (narrow). */
    readonly top: number | null;
    readonly suffix: boolean;
  };
  readonly packetR: number;
  /** Orchestrator or client to a service. */
  readonly command: (service: Service) => readonly Point[];
  /** Choreography: service to the next one (forward) or the previous one (back). */
  readonly hop: (from: Service, to: Service) => readonly Point[];
  readonly readerLane: readonly Point[];
  readonly otherLane: readonly Point[] | null;
}

const SERVICE_X = { order: 150, inventory: 370, payment: 590, shipping: 810 } as const;

/** Wide stage: services in a row in step order, the orchestrator and the reader above. */
function wideLayout(): Layout {
  const serviceY = 190;
  const services = Object.fromEntries(
    SERVICES.map((service) => [service, { x: SERVICE_X[service], y: serviceY, w: 150, h: 62 }]),
  ) as Record<Service, Box>;
  const coordinator = { x: 700, y: 52, w: 170, h: 60 };
  const value = (service: Service, size: number): ValueSpot => ({
    x: SERVICE_X[service],
    y: 266,
    anchor: "middle",
    size,
  });
  return {
    width: 1000,
    height: 420,
    font: 14,
    glyph: 1,
    coordinator,
    reader: { x: 150, y: 52, w: 128, h: 58 },
    other: { x: 370, y: 52, w: 128, h: 58 },
    services,
    caption: 12,
    values: {
      order: value("order", 30),
      inventory: value("inventory", 34),
      payment: value("payment", 28),
      shipping: value("shipping", 18),
    },
    statusValue: { x: coordinator.x + coordinator.w / 2 + 14, y: 60, anchor: "start", size: 20 },
    readerValue: { x: 222, y: 60, anchor: "start", size: 15 },
    steps: { badgeDx: -80, labelDx: -66, dy: 25, r: 9, text: 12, top: 326, suffix: true },
    packetR: 6,
    command: (service) => [
      [coordinator.x, coordinator.y + coordinator.h / 2],
      [SERVICE_X[service], serviceY - 31],
    ],
    hop: (from, to) => {
      const forward = SERVICES.indexOf(to) > SERVICES.indexOf(from);
      const y = forward ? serviceY - 8 : serviceY + 8;
      const sign = forward ? 1 : -1;
      return [
        [SERVICE_X[from] + sign * 75, y],
        [SERVICE_X[to] - sign * 75, y],
      ];
    },
    readerLane: [
      [150, 81],
      [150, serviceY - 31],
    ],
    otherLane: [
      [370, 81],
      [370, serviceY - 31],
    ],
  };
}

const NARROW_ROWS = { order: 122, inventory: 212, payment: 302, shipping: 392 } as const;

/** Narrow stage: services stacked, each row with its value and step list to the right. */
function narrowLayout(): Layout {
  const x = 150;
  const services = Object.fromEntries(
    SERVICES.map((service) => [service, { x, y: NARROW_ROWS[service], w: 96, h: 50 }]),
  ) as Record<Service, Box>;
  const coordinator = { x: 48, y: 34, w: 86, h: 46 };
  const value = (service: Service, size: number): ValueSpot => ({
    x: 210,
    y: NARROW_ROWS[service] + 4,
    anchor: "start",
    size,
  });
  return {
    width: 400,
    height: 430,
    font: 10.5,
    glyph: 0.62,
    coordinator,
    reader: { x, y: 34, w: 86, h: 46 },
    other: null,
    services,
    caption: 9.5,
    values: {
      order: value("order", 14),
      inventory: value("inventory", 20),
      payment: value("payment", 17),
      shipping: value("shipping", 12),
    },
    statusValue: null,
    readerValue: { x: 205, y: 42, anchor: "start", size: 15 },
    steps: { badgeDx: 146, labelDx: 156, dy: 18, r: 7, text: 10.5, top: null, suffix: false },
    packetR: 4.5,
    command: (service) => [
      [coordinator.x, coordinator.y + coordinator.h / 2],
      [coordinator.x, NARROW_ROWS[service]],
      [x - 48, NARROW_ROWS[service]],
    ],
    hop: (from, to) => {
      const forward = SERVICES.indexOf(to) > SERVICES.indexOf(from);
      const lane = forward ? x - 16 : x + 16;
      const sign = forward ? 1 : -1;
      return [
        [lane, NARROW_ROWS[from] + sign * 25],
        [lane, NARROW_ROWS[to] - sign * 25],
      ];
    },
    readerLane: [
      [x, 57],
      [x, NARROW_ROWS.order - 25],
    ],
    otherLane: null,
  };
}

const STATUS_TONE: Record<Tone, StageStatus["tone"]> = {
  idle: "ok",
  on: "ok",
  fail: "fail",
  block: "block",
  probe: "probe",
};

const isService = (actor: Actor): actor is Service => SERVICES.includes(actor as Service);

export function SagaDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState<SimulationParams>(DEFAULT_PARAMS);
  const [now, setNow] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const trace = useMemo(() => runScenario(params), [params]);
  const endings = useMemo(
    () =>
      Object.fromEntries(
        FAIL_POINTS.map((failAt) => [failAt, endingOf(runScenario({ ...params, failAt }))]),
      ) as Record<FailPoint, Ending>,
    [params],
  );
  const drawn = useMemo(() => ({ messages: messagesOf(trace), steps: stepsOf(trace) }), [trace]);
  const endAt = trace.endsAt + END_PAUSE_MS;
  const { state } = stateAt(trace, now);
  const finished = now >= trace.endsAt;
  const ending = endingOf(trace);
  const orchestrated = params.coordination === "orchestration";

  const status: StageStatus = finished
    ? { text: copy.endings[ending], tone: STATUS_TONE[ENDING_TONE[ending]] }
    : {
        text: state.saga.status,
        tone: state.saga.status === "compensating" ? "block" : "ok",
      };

  // The model is a fixed schedule queried at any time, so the clock moves continuously.
  useStageClock((ms) => setNow((current) => Math.min(current + ms, endAt)), now, status);

  const restart = (change: Partial<SimulationParams>) => {
    setParams((current) => ({ ...current, ...change }));
    setNow(0);
  };

  const L = narrow ? narrowLayout() : wideLayout();

  const pathOf = (message: Message): readonly Point[] | null => {
    if (message.self) return null;
    if (message.from === "other-order") return L.otherLane;
    if (isService(message.from) && isService(message.to)) return L.hop(message.from, message.to);
    if (isService(message.to)) return L.command(message.to);
    if (isService(message.from)) return [...L.command(message.from)].toReversed();
    return null;
  };

  /** Lanes drawn under the packets: one per path the run can use. */
  const lanes: { key: string; points: readonly Point[]; faded: boolean }[] = [];
  for (const service of SERVICES) {
    const used = orchestrated || service === "order";
    if (used) lanes.push({ key: `cmd-${service}`, points: L.command(service), faded: false });
  }
  if (!orchestrated) {
    for (const [index, service] of SERVICES.entries()) {
      const nextService = SERVICES[index + 1];
      if (!nextService) continue;
      lanes.push({ key: `fwd-${service}`, points: L.hop(service, nextService), faded: false });
      lanes.push({ key: `back-${service}`, points: L.hop(nextService, service), faded: false });
    }
  }
  const inFlight = drawn.messages.filter(
    (message) => now >= message.sentAt && now < message.arrivesAt,
  );
  const laneTone = (points: readonly Point[]): Tone => {
    const flying = inFlight.find((message) => {
      const path = pathOf(message);
      return path !== null && (samePath(path, points) || samePath([...path].toReversed(), points));
    });
    return flying ? flying.tone : "idle";
  };

  const reader = readerView(trace, now);
  const readFlash = reader !== null && now < params.readAtMs + READ_FLASH_MS;
  const readerTone: Tone =
    reader === null
      ? "idle"
      : reader.order === "PENDING"
        ? "probe"
        : finished && trace.outcome.reader === "dirty-read"
          ? "fail"
          : orderTone(reader.order);

  const drift = stockDrift(state);
  const net = state.payment.charged - state.payment.refunded;
  const values: Record<
    Service,
    { value: string | number; tone: Tone; sub?: string; subTone?: Tone }
  > = {
    order: {
      value: state.order === "none" ? "-" : state.order,
      tone: orderTone(state.order),
    },
    inventory: {
      value: state.stock.available,
      tone: drift === 0 ? "on" : "fail",
      ...(state.stock.holds.length > 0 ? { sub: copy.held(state.stock.holds.length) } : {}),
    },
    payment: {
      value: net,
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

  const stepText = (step: Step): string => {
    const name = step.kind === "other" ? copy.otherStep : (step.action ?? "");
    if (!L.steps.suffix) return name;
    const suffix = step.lost ? copy.lost : copy.stepSuffix[step.kind];
    return suffix ? `${name} ${suffix}` : name;
  };

  /** A step is lit right after it happens; state tones stay. */
  const stepTone = (step: Step): Tone => {
    if (now <= step.at + 600) return step.tone;
    return step.tone === "on" ? "idle" : step.tone;
  };

  const coordinatorLabel = orchestrated ? copy.orchestrator : copy.client;
  const firstCompensation = firstCompensationOf(params.failAt);

  return (
    <section aria-label={copy.title} className="grid w-full gap-4 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1000px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Lanes */}
          {lanes.map((lane) => (
            <Lane
              key={lane.key}
              points={lane.points}
              tone={laneTone(lane.points)}
              weight={laneTone(lane.points) === "idle" ? 1.2 : 2}
              arrow={false}
            />
          ))}
          <Lane
            points={L.readerLane}
            tone={readFlash ? readerTone : "idle"}
            weight={readFlash ? 2 : 1.2}
            dashed
            arrow={false}
          />
          {L.otherLane ? (
            <Lane
              points={L.otherLane}
              tone={laneTone(L.otherLane)}
              weight={laneTone(L.otherLane) === "idle" ? 1.2 : 2}
              arrow={false}
            />
          ) : null}

          {/* Messages in flight, and lost replies */}
          {drawn.messages.map((message) => {
            if (now < message.sentAt) return null;
            const share = travelled(message, now);
            if (message.self) return null;
            const path = pathOf(message);
            if (!path) return null;
            if (message.lost) {
              const lostAt = narrow ? LOST_AT.narrow : LOST_AT.wide;
              if (share < lostAt) {
                return <Packet key={message.id} points={path} t={share} tone="on" r={L.packetR} />;
              }
              // The X stays until the resend leaves.
              return now < message.arrivesAt + 400 ? (
                <Packet
                  key={message.id}
                  points={path}
                  t={lostAt}
                  tone="fail"
                  r={L.packetR + 1}
                  mark="x"
                />
              ) : null;
            }
            return share < 1 ? (
              <Packet key={message.id} points={path} t={share} tone={message.tone} r={L.packetR} />
            ) : null;
          })}

          {/* Nodes */}
          <g opacity={orchestrated ? 1 : 0.85}>
            <Node
              {...nodeBox(L.coordinator)}
              role={orchestrated ? "gate" : "client"}
              glyph={orchestrated ? "worker" : "client"}
              label={coordinatorLabel}
              fontSize={L.font}
              glyphScale={L.glyph}
            />
          </g>
          <Node
            {...nodeBox(L.reader)}
            role="client"
            glyph="client"
            label={copy.reader}
            fontSize={L.font}
            glyphScale={L.glyph}
            {...(readFlash ? { tone: readerTone } : {})}
          />
          {L.other ? (
            <Node
              {...nodeBox(L.other)}
              role="client"
              glyph="users"
              label={copy.otherOrder}
              fontSize={L.font}
              glyphScale={L.glyph}
            />
          ) : null}
          {SERVICES.map((service) => {
            const tone = serviceTone(drawn.steps, service, now);
            return (
              <Node
                key={service}
                {...nodeBox(L.services[service])}
                role={SERVICE_ROLE[service]}
                glyph={SERVICE_GLYPH[service]}
                label={copy.services[service]}
                fontSize={L.font}
                glyphScale={L.glyph}
                {...(tone ? { tone } : {})}
              />
            );
          })}

          {/* Redelivery to the same service (choreography): a loop mark on the node */}
          {drawn.messages.map((message) => {
            if (!message.self || !isService(message.to)) return null;
            if (now < message.sentAt || now >= message.arrivesAt) return null;
            const box = L.services[message.to];
            return (
              <LoopMark
                key={message.id}
                x={box.x + box.w / 2 - 12}
                y={box.y - box.h / 2 + 12}
                size={narrow ? 11 : 14}
                tone={message.tone}
              />
            );
          })}

          {/* Each service's steps, numbered in the order they happened */}
          {SERVICES.map((service) => {
            const list = drawn.steps.filter((step) => step.service === service);
            const box = L.services[service];
            const top = L.steps.top ?? box.y - ((list.length - 1) * L.steps.dy) / 2;
            const x0 = box.x;
            return list.map((step, index) => {
              if (now < step.at) return null;
              const y = top + index * L.steps.dy;
              const tone = stepTone(step);
              const lit = tone !== "idle";
              return (
                <g key={step.n} data-step-kind={step.kind}>
                  <StepBadge x={x0 + L.steps.badgeDx} y={y} n={step.n} tone={tone} r={L.steps.r} />
                  <Label
                    x={x0 + L.steps.labelDx}
                    y={y}
                    anchor="start"
                    size={L.steps.text}
                    weight={lit ? 600 : 500}
                    tone={lit ? tone : "on"}
                    mono={step.kind !== "other"}
                  >
                    {stepText(step)}
                  </Label>
                </g>
              );
            });
          })}

          {/* The values, next to the service they measure */}
          {SERVICES.map((service) => {
            const spot = L.values[service];
            const value = values[service];
            return (
              <SpacedValue
                key={service}
                x={spot.x}
                y={spot.y}
                anchor={spot.anchor}
                size={spot.size}
                captionSize={L.caption}
                caption={copy.values[service]}
                value={value.value}
                tone={value.tone}
                {...(value.sub ? { sub: value.sub } : {})}
                {...(value.subTone ? { subTone: value.subTone } : {})}
              />
            );
          })}
          {L.statusValue && orchestrated ? (
            <SpacedValue
              x={L.statusValue.x}
              y={L.statusValue.y}
              anchor={L.statusValue.anchor}
              size={L.statusValue.size}
              captionSize={L.caption}
              caption={copy.sagaStatus}
              value={state.saga.status}
              tone={
                state.saga.status === "compensating" || state.saga.status === "compensated"
                  ? "block"
                  : state.saga.status === "stuck"
                    ? "fail"
                    : "on"
              }
            />
          ) : null}
          <SpacedValue
            x={L.readerValue.x}
            y={L.readerValue.y}
            anchor={L.readerValue.anchor}
            size={L.readerValue.size}
            captionSize={L.caption}
            caption={copy.readerSaw}
            value={reader === null || reader.order === "none" ? "-" : reader.order}
            tone={readerTone}
          />
        </Diagram>
      </div>

      <div className="border-t border-slate-300/70 px-2 pt-4 sm:px-4">
        <ControlColumns template="minmax(0, 1fr) minmax(0, 1.25fr) minmax(0, 1.1fr)">
          <ControlColumn title={copy.sagaTitle} restarts>
            <ChoiceControl
              label={copy.coordination}
              tip={copy.coordinationTip}
              value={params.coordination}
              options={(["orchestration", "choreography"] as const).map((value) => ({
                value,
                label: copy.coordinations[value],
              }))}
              onChange={(coordination) => restart({ coordination })}
            />
            <RangeControl
              label={copy.retries}
              param={CONFIG_NAMES.maxAttempts}
              tip={copy.retriesTip}
              value={params.maxAttempts}
              min={0}
              max={4}
              step={1}
              onChange={(maxAttempts) => restart({ maxAttempts })}
            />
          </ControlColumn>
          <ControlColumn title={copy.failTitle} tip={copy.failTip} restarts>
            <FailPicker
              copy={copy}
              param={CONFIG_NAMES.failAt}
              value={params.failAt}
              endings={endings}
              onChange={(failAt) => restart({ failAt })}
            />
            <fieldset disabled={firstCompensation === null} className="min-w-0 disabled:opacity-40">
              <SwitchControl
                label={copy.lostReply}
                spec={firstCompensation ?? copy.noCompensation}
                tip={copy.lostReplyTip}
                checked={params.isCompensationReplyLost}
                onChange={(isCompensationReplyLost) => restart({ isCompensationReplyLost })}
              />
            </fieldset>
          </ControlColumn>
          <ControlColumn title={copy.compensationTitle} restarts>
            <ChoiceControl
              label={copy.release}
              param="releaseStock"
              tip={copy.releaseTip}
              value={params.compensation}
              options={(["semantic", "restore-snapshot"] as const).map((value) => ({
                value,
                label: copy.releaseStyles[value],
              }))}
              onChange={(compensation) => restart({ compensation })}
            />
            <SwitchControl
              label={copy.idempotent}
              spec={copy.idempotentSpec}
              tip={copy.idempotentTip}
              checked={params.isIdempotent}
              onChange={(isIdempotent) => restart({ isIdempotent })}
            />
            <SwitchControl
              label={copy.semanticLock}
              spec={copy.semanticLockSpec}
              tip={copy.semanticLockTip}
              checked={params.countermeasure === "semantic-lock"}
              onChange={(locked) => restart({ countermeasure: locked ? "semantic-lock" : "none" })}
            />
            <RangeControl
              label={copy.readAt}
              param="readAtMs"
              tip={copy.readAtTip}
              value={params.readAtMs}
              min={200}
              max={6400}
              step={200}
              format={(value) => `${(value / 1000).toFixed(1)}s`}
              onChange={(readAtMs) => restart({ readAtMs })}
            />
          </ControlColumn>
        </ControlColumns>
      </div>
    </section>
  );
}

/** Extra room between a value and its caption and sub line, so their text boxes don't touch. */
const VALUE_GAP = 3;

/** A ValueLabel whose caption and sub line sit VALUE_GAP further from the value. */
function SpacedValue({
  x,
  y,
  anchor,
  size,
  captionSize,
  caption,
  value,
  tone,
  sub,
  subTone,
}: {
  readonly x: number;
  readonly y: number;
  readonly anchor: "start" | "middle";
  readonly size: number;
  readonly captionSize: number;
  readonly caption: string;
  readonly value: string | number;
  readonly tone: Tone;
  readonly sub?: string;
  readonly subTone?: Tone;
}) {
  const offset = size * 0.62 + captionSize * 0.7 + VALUE_GAP;
  return (
    <g>
      <Label x={x} y={y - offset} anchor={anchor} size={captionSize}>
        {caption}
      </Label>
      <ValueLabel x={x} y={y} anchor={anchor} size={size} value={value} tone={tone} />
      {sub ? (
        <Label
          x={x}
          y={y + offset}
          anchor={anchor}
          size={captionSize}
          weight={500}
          tone={subTone ?? "idle"}
          mono
        >
          {sub}
        </Label>
      ) : null}
    </g>
  );
}

function nodeBox(box: Box) {
  return { x: box.x, y: box.y, w: box.w, h: box.h };
}

function samePath(a: readonly Point[], b: readonly Point[]): boolean {
  return (
    a.length === b.length &&
    a.every((point, index) => point[0] === b[index]?.[0] && point[1] === b[index]?.[1])
  );
}

/** The compensation that runs first when `failAt` refuses, or null when none runs. */
function firstCompensationOf(failAt: FailPoint): string | null {
  const index = ORDER_SAGA.steps.findIndex((step) => step.name === failAt);
  if (index <= 0) return null;
  const done = ORDER_SAGA.steps.slice(0, index).filter((step) => step.compensation);
  if (ORDER_SAGA.steps[index]?.kind === "retriable") return null;
  return done.at(-1)?.compensation ?? null;
}

/** Fail points as segments in mono, each with a dot in the tone it ends in. */
function FailPicker({
  copy,
  param,
  value,
  endings,
  onChange,
}: {
  readonly copy: StageCopy;
  readonly param: string;
  readonly value: FailPoint;
  readonly endings: Record<FailPoint, Ending>;
  readonly onChange: (value: FailPoint) => void;
}) {
  return (
    <ChoiceControl<FailPoint>
      label={copy.failStep}
      param={param}
      value={value}
      options={FAIL_POINTS.map((failAt) => {
        const ending = endings[failAt];
        return {
          value: failAt,
          label: (
            <span className="inline-flex items-center gap-1.5" title={copy.endings[ending]}>
              <span className={failAt === "none" ? "" : "font-mono"}>
                {failAt === "none" ? copy.failNone : failAt}
              </span>
              <span
                aria-hidden="true"
                className="inline-block size-1.5 rounded-full"
                style={{ backgroundColor: toneColor(ENDING_TONE[ending]) }}
              />
              <span className="sr-only">{copy.endings[ending]}</span>
            </span>
          ),
        };
      })}
      onChange={onChange}
    />
  );
}
