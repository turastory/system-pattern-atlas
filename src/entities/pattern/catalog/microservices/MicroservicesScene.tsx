import { COPY } from "@/entities/pattern/catalog/microservices/copy";
import { BINARIES, RECORDED } from "@/entities/pattern/catalog/microservices/recordedRuns";
import {
  legsOf,
  MONOLITH_ORDERS_PER_SERVICE_ORDER,
  txCounts,
  type Leg,
  type Part,
  type SceneId,
  type TxVariant,
} from "@/entities/pattern/catalog/microservices/simulation";
import { legMomentAt, legTone } from "@/entities/pattern/catalog/microservices/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { INK, ROLE_FILL, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { TimeAxis, TimeRow, type TimeScale, type TimeSpan } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene, looping with no controls. */
export function MicroservicesScene({ scene }: { readonly scene: SceneId | "costs" }) {
  const copy = COPY[useLocale()];
  switch (scene) {
    case "monolith":
      return <MonolithScene copy={copy} />;
    case "deploy":
      return <DeployScene copy={copy} />;
    case "hops":
      return <HopsScene copy={copy} />;
    case "slow":
      return <SlowScene copy={copy} />;
    case "saga":
      return <SagaScene copy={copy} />;
    case "costs":
      return <CostsScene copy={copy} />;
  }
}

/** A plain labelled box: a package inside a binary, or a binary. */
function Box({
  x,
  y,
  w,
  h,
  text,
  role = "service",
  tone,
  size = 10,
  dashed = false,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly text?: string;
  readonly role?: keyof typeof ROLE_FILL;
  readonly tone?: Tone;
  readonly size?: number;
  readonly dashed?: boolean;
}) {
  const state = tone === "fail" || tone === "block" || tone === "probe";
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={6}
        fill={dashed ? "none" : state ? toneColor(tone) : ROLE_FILL[role]}
        fillOpacity={state ? 0.18 : 1}
        stroke={state ? toneColor(tone) : dashed ? WIRE : INK}
        strokeWidth={state ? 1.6 : 1}
        strokeDasharray={dashed ? "4 3" : undefined}
      />
      {text ? (
        <Label x={x + w / 2} y={y + h / 2} size={size} tone="on" weight={600}>
          {text}
        </Label>
      ) : null}
    </g>
  );
}

/** A packet for the leg in flight between the centres of two parts. */
function LegPacket({
  leg,
  t,
  at,
  r = 4.5,
}: {
  readonly leg: Leg;
  readonly t: number;
  /** The route between two parts, kept clear of the box labels. */
  readonly at: (from: Part, to: Part) => Point[];
  readonly r?: number;
}) {
  return (
    <Packet
      points={at(leg.from, leg.to)}
      t={t}
      tone={legTone(leg)}
      r={r}
      mark={leg.kind === "declined" ? "x" : undefined}
    />
  );
}

/* ---------- Chapter 1: one process, one transaction ---------- */

const MONO_ORDERS = [4, 5] as const;
const MONO_LEGS = MONO_ORDERS.flatMap((id) => legsOf(id, { compensate: false }));
const MONO_LEG_MS = 600;

function MonolithScene({ copy }: { readonly copy: Copy }) {
  const length = MONO_LEGS.length * MONO_LEG_MS;
  const time = useLoopTime(length + HOLD_MS, length);
  const moment = legMomentAt(MONO_LEGS.length, MONO_LEG_MS, Math.min(time, length));
  const ended = time >= length;
  const leg = moment.current ? MONO_LEGS[moment.current.index] : undefined;
  const declinedShown = MONO_LEGS.slice(0, moment.done).some((item) => item.kind === "declined");
  const at: Record<Part, Point> = { order: [78, 82], inventory: [176, 82], payment: [274, 82] };
  const height = 236;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Box x={18} y={36} w={316} h={96} role="worker" dashed />
      <Label x={26} y={26} anchor="start" size={10} weight={600} tone="on">
        {`${copy.monolith} (${copy.process})`}
      </Label>
      {(["order", "inventory", "payment"] as const).map((part) => (
        <Box
          key={part}
          x={at[part][0] - 40}
          y={at[part][1] - 18}
          w={80}
          h={36}
          text={copy.part[part]}
          tone={part === "payment" && leg?.kind === "declined" ? "fail" : undefined}
        />
      ))}
      <Node
        x={176}
        y={164}
        w={110}
        h={36}
        role="store"
        label={copy.db}
        fontSize={10}
        glyphScale={0.6}
      />
      <Lane
        points={[
          [176, 132],
          [176, 146],
        ]}
        tone="idle"
        weight={1}
        arrow={false}
      />
      <Label x={248} y={164} anchor="start" size={9}>
        {copy.oneTx}
      </Label>
      {leg && moment.current ? (
        <LegPacket
          leg={leg}
          t={moment.current.t}
          at={(from, to) => [
            [at[from][0], 54],
            [at[to][0], 54],
          ]}
        />
      ) : null}
      {leg ? (
        <Label x={10} y={height - 30} anchor="start" size={10.5} weight={600} tone="on">
          {copy.orderN(leg.orderId)}
        </Label>
      ) : null}
      {declinedShown ? (
        <Label x={WIDTH - 10} y={height - 30} anchor="end" size={10} tone="fail" weight={600}>
          {`${copy.orderN(5)} ${copy.declined}: ${copy.rolledBack}`}
        </Label>
      ) : null}
      {ended ? (
        <Label x={WIDTH - 10} y={height - 12} anchor="end" size={12} weight={700} tone="probe">
          {copy.monolithOutcome(RECORDED.latency.monolith.p50Us)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: rebuild only what changed ---------- */

const DEPLOY_MS = 5_000;

function DeployScene({ copy }: { readonly copy: Copy }) {
  const time = useLoopTime(DEPLOY_MS + HOLD_MS, DEPLOY_MS);
  const share = Math.min(time, DEPLOY_MS) / DEPLOY_MS;
  const changeShown = share > 0.15;
  /** Binaries reveal their rebuild result one by one after the change. */
  const revealed = Math.max(0, Math.min(BINARIES.length, Math.floor((share - 0.35) / 0.15) + 1));
  const ended = time >= DEPLOY_MS;
  const tone = (binary: (typeof BINARIES)[number], index: number): Tone | undefined =>
    index < revealed ? (RECORDED.deployChanged[binary] ? "probe" : undefined) : undefined;
  const status = (binary: (typeof BINARIES)[number], index: number) =>
    index < revealed ? (RECORDED.deployChanged[binary] ? copy.rebuilt : copy.same) : "";
  const parts = ["order", "inventory", "payment"] as const;
  const services = BINARIES.slice(1);
  const changedServices = services.filter((binary) => RECORDED.deployChanged[binary]).length;
  const height = 236;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={10} y={20} anchor="start" size={10} weight={600} tone="on">
        {copy.monolith}
      </Label>
      <Box x={10} y={30} w={332} h={58} role="worker" tone={tone("monolith", 0)} />
      <Label x={18} y={42} anchor="start" size={9} mono tone="on">
        monolith
      </Label>
      {parts.map((part, index) => (
        <Box
          key={part}
          x={24 + index * 106}
          y={50}
          w={92}
          h={28}
          text={copy.part[part]}
          size={9.5}
          tone={part === "payment" && changeShown ? "block" : undefined}
        />
      ))}
      <Label
        x={WIDTH - 12}
        y={42}
        anchor="end"
        size={9}
        weight={600}
        tone={tone("monolith", 0) ?? "idle"}
      >
        {status("monolith", 0)}
      </Label>

      <Label x={10} y={112} anchor="start" size={10} weight={600} tone="on">
        {copy.services}
      </Label>
      {services.map((binary, index) => {
        const x = 10 + index * 113;
        const part = parts[index] ?? "order";
        return (
          <g key={binary}>
            <Box x={x} y={122} w={106} h={58} role="worker" tone={tone(binary, index + 1)} />
            <Label x={x + 8} y={134} anchor="start" size={9} mono tone="on">
              {binary}
            </Label>
            <Box
              x={x + 8}
              y={142}
              w={90}
              h={28}
              text={copy.part[part]}
              size={9.5}
              tone={part === "payment" && changeShown ? "block" : undefined}
            />
            <Label
              x={x + 53}
              y={194}
              size={9}
              weight={600}
              tone={tone(binary, index + 1) ?? "idle"}
            >
              {status(binary, index + 1)}
            </Label>
          </g>
        );
      })}
      {changeShown && !ended ? (
        <Label x={10} y={height - 14} anchor="start" size={10} tone="block" weight={600}>
          {`payment/payment.go: ${copy.changed}`}
        </Label>
      ) : null}
      {ended ? (
        <Label x={WIDTH - 10} y={height - 14} anchor="end" size={12} weight={700} tone="probe">
          {copy.deployOutcome(copy.of(1, 1), copy.of(changedServices, services.length))}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 3: network hops ---------- */

const HOPS_MS = 6_000;
const SERVICE_LEGS = legsOf(1, { compensate: true });

function HopsScene({ copy }: { readonly copy: Copy }) {
  const time = useLoopTime(HOPS_MS + HOLD_MS, HOPS_MS);
  const ms = Math.min(time, HOPS_MS);
  const ended = time >= HOPS_MS;
  const monoOrders = MONOLITH_ORDERS_PER_SERVICE_ORDER;
  const monoLegMs = HOPS_MS / (monoOrders * SERVICE_LEGS.length);
  const mono = legMomentAt(monoOrders * SERVICE_LEGS.length, monoLegMs, ms);
  const svc = legMomentAt(SERVICE_LEGS.length, HOPS_MS / SERVICE_LEGS.length, ms);
  const monoAt: Record<Part, Point> = {
    order: [150, 52],
    inventory: [206, 52],
    payment: [262, 52],
  };
  const svcAt: Record<Part, Point> = {
    order: [56, 152],
    inventory: [196, 124],
    payment: [306, 168],
  };
  /** Edge of a service box facing the other end of the wire. */
  const svcEdge = (part: Part): Point =>
    part === "order"
      ? [svcAt.order[0] + 34, svcAt.order[1]]
      : [svcAt[part][0] - 34, svcAt[part][1]];
  const svcRoute = (from: Part, to: Part): Point[] => [svcEdge(from), svcEdge(to)];
  const monoRoute = (from: Part, to: Part): Point[] => [
    [monoAt[from][0], 35],
    [monoAt[to][0], 35],
  ];
  const monoLeg = mono.current ? SERVICE_LEGS[mono.current.index % SERVICE_LEGS.length] : undefined;
  const svcLeg = svc.current ? SERVICE_LEGS[svc.current.index] : undefined;
  const monoDone = Math.floor(mono.done / SERVICE_LEGS.length);
  const svcDone = Math.floor(svc.done / SERVICE_LEGS.length);
  const callsDone = SERVICE_LEGS.slice(0, svc.done).filter((leg) => leg.kind === "call").length;
  const height = 236;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={10} y={20} anchor="start" size={10} weight={600} tone="on">
        {copy.monolith}
      </Label>
      <Box x={116} y={26} w={180} h={48} role="worker" dashed />
      {(["order", "inventory", "payment"] as const).map((part) => (
        <Box
          key={part}
          x={monoAt[part][0] - 25}
          y={monoAt[part][1] - 12}
          w={50}
          h={24}
          text={copy.part[part]}
          size={8.5}
        />
      ))}
      {monoLeg && mono.current ? (
        <LegPacket leg={monoLeg} t={mono.current.t} at={monoRoute} r={3.5} />
      ) : null}
      <Label x={10} y={42} anchor="start" size={10} mono tone="on">
        {copy.ordersDone(monoDone)}
      </Label>
      <Label x={10} y={58} anchor="start" size={9} mono>
        {copy.p50(RECORDED.latency.monolith.p50Us)}
      </Label>

      <path d={`M10 96H${WIDTH - 10}`} stroke={WIRE} strokeWidth={0.8} strokeDasharray="3 3" />
      <Label x={10} y={112} anchor="start" size={10} weight={600} tone="on">
        {copy.services}
      </Label>
      <Lane points={svcRoute("order", "inventory")} tone="idle" weight={1} arrow={false} />
      <Lane points={svcRoute("order", "payment")} tone="idle" weight={1} arrow={false} />
      {(["order", "inventory", "payment"] as const).map((part) => (
        <Box
          key={part}
          x={svcAt[part][0] - 34}
          y={svcAt[part][1] - 14}
          w={68}
          h={28}
          text={copy.part[part]}
          size={9.5}
        />
      ))}
      {svcLeg && svc.current ? <LegPacket leg={svcLeg} t={svc.current.t} at={svcRoute} /> : null}
      <Label x={10} y={height - 46} anchor="start" size={10} mono tone="on">
        {copy.ordersDone(svcDone)}
      </Label>
      <Label x={10} y={height - 30} anchor="start" size={9} mono>
        {`${copy.p50(RECORDED.latency.services.p50Us)}, ${copy.networkCalls(callsDone)}`}
      </Label>
      {ended ? (
        <Label x={WIDTH - 10} y={height - 12} anchor="end" size={12} weight={700} tone="block">
          {`${copy.p50(RECORDED.latency.monolith.p50Us)} / ${copy.p50(RECORDED.latency.services.p50Us)}`}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 4: timeouts and a breaker ---------- */

const SLOW_MS = 6_000;
const SLOW_SCALE: TimeScale = { x: 120, w: 214, maxMs: RECORDED.slow.noTimeout.totalMs };

/** The orders of one recorded run end to end: each call to payment as an equal share. */
export function slowSpans(row: keyof typeof RECORDED.slow): TimeSpan[] {
  const run = RECORDED.slow[row];
  const each = run.totalMs / run.paymentCalls;
  const spans: TimeSpan[] = [];
  for (let i = 0; i < run.paymentCalls; i++)
    spans.push({
      from: i * each,
      to: (i + 1) * each - Math.min(40, each * 0.08),
      tone: run.failed > 0 ? "fail" : "on",
    });
  return spans;
}

function SlowScene({ copy }: { readonly copy: Copy }) {
  const time = useLoopTime(SLOW_MS + HOLD_MS, SLOW_MS);
  const nowMs = (Math.min(time, SLOW_MS) / SLOW_MS) * SLOW_SCALE.maxMs;
  const ended = time >= SLOW_MS;
  const rows = ["noTimeout", "timeout300", "breaker"] as const;
  const height = 222;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={10} y={18} anchor="start" size={10} weight={600} tone="on">
        {copy.slowTitle}
      </Label>
      {rows.map((row, index) => {
        const y = 50 + index * 40;
        const run = RECORDED.slow[row];
        const spans = slowSpans(row)
          .filter((span) => span.from < nowMs)
          .map((span) => ({ ...span, to: Math.min(span.to, nowMs) }));
        const rejected = run.orders - run.paymentCalls;
        const doneAt = run.totalMs;
        return (
          <g key={row}>
            <Label x={10} y={y - 6} anchor="start" size={9.5} weight={600} tone="on">
              {copy.slowRows[row]}
            </Label>
            <Label
              x={10}
              y={y + 8}
              anchor="start"
              size={8.5}
              mono
              tone={nowMs >= doneAt ? (run.failed > 0 ? "fail" : "on") : "idle"}
            >
              {nowMs >= doneAt ? copy.slowResult(run.orders, run.failed, run.totalMs) : ""}
            </Label>
            <TimeRow
              scale={SLOW_SCALE}
              y={y}
              h={9}
              spans={spans}
              marks={
                rejected > 0 && nowMs >= doneAt
                  ? [{ at: run.totalMs, shape: "dot", tone: "block" }]
                  : []
              }
            />
            {rejected > 0 && nowMs >= doneAt ? (
              <Label x={SLOW_SCALE.x + 26} y={y + 12} anchor="start" size={8} tone="block" mono>
                {copy.breakerOpen(rejected)}
              </Label>
            ) : null}
          </g>
        );
      })}
      <TimeAxis
        scale={SLOW_SCALE}
        y={164}
        ticks={[0, 2_000, 4_000, 6_000, 8_000, 10_000]}
        format={(ms) => copy.seconds(ms)}
        size={8.5}
      />
      {ended ? (
        <Label x={WIDTH - 10} y={height - 12} anchor="end" size={10.5} weight={700} tone="fail">
          {copy.lateCharges(RECORDED.slow.timeout300.charged)}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: compensation ---------- */

const SAGA_MS = 5_500;
const SAGA_ORDERS = RECORDED.tx.saga.orders;

function SagaScene({ copy }: { readonly copy: Copy }) {
  const time = useLoopTime(SAGA_MS + HOLD_MS, SAGA_MS);
  const ms = Math.min(time, SAGA_MS);
  const n = Math.round((ms / SAGA_MS) * SAGA_ORDERS);
  const rows = ["noCompensation", "saga", "sagaCrash"] as const satisfies readonly TxVariant[];
  const cols = [
    { key: "reserved", x: 196 },
    { key: "charged", x: 262 },
    { key: "leaked", x: 334 },
  ] as const;
  const height = 196;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={10} y={18} anchor="start" size={10} weight={600} tone="on" mono>
        {copy.sagaHeader(n, SAGA_ORDERS)}
      </Label>
      {cols.map((col) => (
        <Label key={col.key} x={col.x} y={46} anchor="end" size={9} weight={600}>
          {copy[col.key]}
        </Label>
      ))}
      <path d={`M10 56H${WIDTH - 10}`} stroke={WIRE} strokeWidth={0.8} />
      {rows.map((variant, index) => {
        const y = 78 + index * 30;
        const counts = txCounts(variant, n);
        return (
          <g key={variant}>
            <Label x={10} y={y} anchor="start" size={10} weight={600} tone="on">
              {copy.sagaRows[variant]}
            </Label>
            <Label x={cols[0].x} y={y} anchor="end" size={11} mono tone="on">
              {copy.num(counts.reserved)}
            </Label>
            <Label x={cols[1].x} y={y} anchor="end" size={11} mono tone="on">
              {copy.num(counts.charged)}
            </Label>
            <Label
              x={cols[2].x}
              y={y}
              anchor="end"
              size={13}
              weight={700}
              mono
              tone={counts.leaked > 0 ? "fail" : "probe"}
            >
              {copy.num(counts.leaked)}
            </Label>
          </g>
        );
      })}
    </Diagram>
  );
}

/* ---------- Chapter 6: the recorded costs side by side ---------- */

const COSTS_MS = 5_000;

function CostsScene({ copy }: { readonly copy: Copy }) {
  const time = useLoopTime(COSTS_MS + HOLD_MS, COSTS_MS);
  const rows = [
    {
      name: copy.costsRows.rebuilt,
      mono: copy.of(1, 1),
      svc: copy.of(1, 3),
    },
    {
      name: copy.costsRows.calls,
      mono: "0",
      svc: String(RECORDED.latency.services.callsPerOrder),
    },
    {
      name: copy.costsRows.p50,
      mono: copy.us(RECORDED.latency.monolith.p50Us),
      svc: copy.us(RECORDED.latency.services.p50Us),
    },
    { name: copy.costsRows.tx, mono: copy.costsTx.monolith, svc: copy.costsTx.services },
    {
      name: copy.costsRows.leaked,
      mono: String(RECORDED.tx.monolith.leaked),
      svc: String(RECORDED.tx.noCompensation.leaked),
    },
  ];
  const shown = Math.min(
    rows.length,
    Math.floor((Math.min(time, COSTS_MS) / COSTS_MS) * rows.length) + 1,
  );
  const height = 214;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={214} y={20} size={10} weight={600} tone="on">
        {copy.monolith}
      </Label>
      <Label x={304} y={20} size={10} weight={600} tone="on">
        {copy.services}
      </Label>
      <path d={`M10 32H${WIDTH - 10}`} stroke={WIRE} strokeWidth={0.8} />
      {rows.slice(0, shown).map((row, index) => {
        const y = 52 + index * 30;
        return (
          <g key={row.name}>
            <Label x={10} y={y} anchor="start" size={9.5} tone="on">
              {row.name}
            </Label>
            <Label x={214} y={y} size={10} mono weight={600} tone="probe">
              {row.mono}
            </Label>
            <Label x={304} y={y} size={10} mono weight={600} tone="block">
              {row.svc}
            </Label>
          </g>
        );
      })}
    </Diagram>
  );
}
