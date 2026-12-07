import { COPY } from "@/entities/pattern/catalog/chain-of-responsibility/copy";
import {
  ENDPOINTS,
  RECORDED,
  WORKLOAD,
} from "@/entities/pattern/catalog/chain-of-responsibility/recordedRuns";
import {
  falloffTrips,
  ORDER_SAMPLE,
  orderChain,
  orderTrips,
  type Order,
  type SceneId,
  type Trip,
} from "@/entities/pattern/catalog/chain-of-responsibility/simulation";
import {
  barWidth,
  EVENT_AT,
  litCount,
  tripPosition,
} from "@/entities/pattern/catalog/chain-of-responsibility/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE, type Role, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_000;
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];

/** One chapter's scene, looping with no controls. */
export function ChainScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "direct":
      return <DirectScene {...props} />;
    case "chain":
      return <ChainAssemblyScene {...props} />;
    case "order":
      return <OrderScene {...props} />;
    case "falloff":
      return <FalloffScene {...props} />;
    case "cost":
      return <CostScene {...props} />;
    case "caddy":
      return <CaddyScene {...props} />;
  }
}

interface SceneProps {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}

function Box({
  x,
  y,
  w,
  h,
  role = "service",
  tone,
  dashed = false,
  children,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly role?: Role;
  readonly tone?: Tone;
  readonly dashed?: boolean;
  readonly children?: React.ReactNode;
}) {
  const state = tone === "fail" || tone === "block" || tone === "probe";
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={4}
        fill={dashed ? "none" : state ? toneColor(tone) : ROLE_FILL[role]}
        fillOpacity={state ? 0.16 : 1}
        stroke={dashed ? WIRE : state ? toneColor(tone) : INK}
        strokeWidth={state ? 1.5 : 1}
        strokeDasharray={dashed ? "3 3" : undefined}
      />
      {children}
    </g>
  );
}

function Summary({
  text,
  y,
  tone,
}: {
  readonly text: string;
  readonly y: number;
  readonly tone: Tone;
}) {
  return (
    <Label x={WIDTH - 10} y={y} anchor="end" size={11} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

/** A small rounded chip with a word in it. */
function Chip({
  x,
  y,
  w,
  text,
  tone,
  on = true,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly text: string;
  readonly tone?: Tone;
  readonly on?: boolean;
}) {
  const state = tone === "fail" || tone === "block" || tone === "probe";
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={14}
        rx={2}
        fill={on ? (state ? toneColor(tone) : ROLE_FILL.gate) : "none"}
        fillOpacity={state ? 0.2 : 1}
        stroke={on ? (state ? toneColor(tone) : INK) : WIRE}
        strokeWidth={0.8}
      />
      <Label x={x + w / 2} y={y + 7.5} size={7} mono tone={on ? (tone ?? "on") : "idle"}>
        {text}
      </Label>
    </g>
  );
}

const statusTone = (status: number | undefined): Tone =>
  status === 200 ? "probe" : status === 429 ? "block" : "fail";

/* ---------- Chapter 1: every endpoint calls the checks itself ---------- */

function DirectScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(ENDPOINTS.length, share);
  const height = 214;
  const perEndpoint = RECORDED.added.direct.lines / ENDPOINTS.length;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={9} weight={700} tone="on">
        {copy.directTitle}
      </Label>
      {ENDPOINTS.map((name, index) => {
        const x = 8 + (index % 2) * 172;
        const y = 26 + Math.floor(index / 2) * 80;
        const on = index < lit;
        return (
          <Box key={name} x={x} y={y} w={164} h={70} role="service" tone={on ? "block" : undefined}>
            <Label x={x + 8} y={y + 12} anchor="start" size={8.5} mono weight={700} tone="on">
              {name}
            </Label>
            <Chip x={x + 8} y={y + 30} w={34} text="block" tone="block" on={on} />
            <Chip x={x + 46} y={y + 30} w={34} text="auth" />
            <Chip x={x + 84} y={y + 30} w={34} text="limit" />
            <Chip x={x + 122} y={y + 30} w={34} text={name.slice(0, 5)} />
            {on ? (
              <Label x={x + 156} y={y + 58} anchor="end" size={8} mono tone="block">
                {copy.linesAdded(perEndpoint)}
              </Label>
            ) : null}
          </Box>
        );
      })}
      {ended ? (
        <Summary
          text={copy.directSummary(RECORDED.added.direct.changed, RECORDED.added.direct.lines)}
          y={height - 12}
          tone="block"
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 2: a chain the server hands each request to ---------- */

const SLOT_W = 60;
const slotX = (slot: number) => 6 + slot * 70;

function ChainAssemblyScene({ copy, share, ended }: SceneProps) {
  const added = share >= EVENT_AT;
  const height = 196;
  const handlers = ["block", "auth", "limit", "routes", "notFound"] as const;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={9} weight={700} tone="on">
        {copy.chainTitle}
      </Label>
      {handlers.map((name, slot) => {
        const isNew = name === "block";
        const x = slotX(slot);
        return (
          <g key={name}>
            {slot > 0 ? (
              <line x1={x - 10} y1={45} x2={x} y2={45} stroke={INK} strokeWidth={1} />
            ) : null}
            <Box
              x={x}
              y={30}
              w={SLOT_W}
              h={30}
              role="gate"
              dashed={isNew && !added}
              tone={isNew && added ? "probe" : undefined}
            >
              <Label x={x + SLOT_W / 2} y={45} size={8} mono tone={isNew && !added ? "idle" : "on"}>
                {isNew && !added ? "" : name}
              </Label>
            </Box>
          </g>
        );
      })}
      {added ? (
        <Label x={slotX(0) + SLOT_W / 2} y={72} size={8} mono tone="probe">
          {copy.linesAdded(RECORDED.added.chain.lines)}
        </Label>
      ) : null}
      <Label x={8} y={98} anchor="start" size={9} weight={700} tone="on">
        {copy.endpoints}
      </Label>
      {ENDPOINTS.map((name, index) => {
        const x = 8 + index * 86;
        return (
          <Box key={name} x={x} y={108} w={78} h={40} role="service">
            <Label x={x + 39} y={121} size={8} mono tone="on">
              {name}
            </Label>
            <Label x={x + 39} y={137} size={7.5}>
              {copy.unchanged}
            </Label>
          </Box>
        );
      })}
      {ended ? (
        <Summary
          text={copy.chainSummary(RECORDED.added.chain.lines)}
          y={height - 12}
          tone="probe"
        />
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapters 3 and 4: requests travelling a chain ---------- */

const ROW_X = 60;
const ROW_W = 56;
const rowSlotX = (slot: number) => ROW_X + slot * 70;
const rowCenter = (slot: number) => rowSlotX(slot) + ROW_W / 2;

/** One chain row: a client, the handlers, run counters, and the drawn requests moving along. */
function ChainRow({
  copy,
  y,
  title,
  names,
  trips,
  share,
  counters,
  endSlot,
}: {
  readonly copy: Copy;
  readonly y: number;
  readonly title: string;
  readonly names: readonly string[];
  readonly trips: readonly Trip[];
  readonly share: number;
  readonly counters?: readonly number[];
  /** Draw an empty end slot after the handlers (a request can fall off there). */
  readonly endSlot?: boolean;
}) {
  const grown = Math.min(1, share / 0.9);
  return (
    <g>
      <Label x={8} y={y} anchor="start" size={9} weight={700} tone="on">
        {title}
      </Label>
      <Box x={8} y={y + 18} w={40} h={28} role="client">
        <Label x={28} y={y + 32} size={7.5} mono tone="on">
          {copy.client}
        </Label>
      </Box>
      {names.map((name, slot) => {
        const x = rowSlotX(slot);
        return (
          <g key={name}>
            <line x1={x - 12} y1={y + 32} x2={x} y2={y + 32} stroke={INK} strokeWidth={1} />
            <Box x={x} y={y + 18} w={ROW_W} h={28} role="gate">
              <Label x={x + ROW_W / 2} y={y + 32} size={8} mono tone="on">
                {name}
              </Label>
            </Box>
            {counters?.[slot] !== undefined ? (
              <Label x={x + ROW_W / 2} y={y + 56} size={7.5} mono>
                {copy.runs(Math.round((counters[slot] ?? 0) * grown))}
              </Label>
            ) : null}
          </g>
        );
      })}
      {endSlot ? (
        <Box x={rowSlotX(names.length)} y={y + 18} w={ROW_W} h={28} dashed>
          <Label x={rowCenter(names.length)} y={y + 32} size={8}>
            {copy.end}
          </Label>
        </Box>
      ) : null}
      {trips.map((trip, index) => {
        const position = tripPosition(index, trips.length, trip.stop, share);
        if (position === undefined) return null;
        const x =
          position < 0 ? 28 + (position + 1) * (rowCenter(0) - 28) : rowCenter(0) + position * 70;
        const arrived = position >= trip.stop;
        return (
          <circle
            key={index}
            cx={x}
            cy={y + 11}
            r={4}
            fill={arrived ? toneColor(statusTone(trip.status)) : trip.alice ? INK : WIRE}
            stroke={INK}
            strokeWidth={0.6}
          />
        );
      })}
    </g>
  );
}

function orderCounters(order: Order): number[] {
  const run = RECORDED.order[order];
  const byName: Record<string, number> = {
    auth: run.authRuns,
    limit: run.limitRuns,
    routes: run.routesRuns,
    notFound: 0,
  };
  return orderChain(order).map((name) => byName[name] ?? 0);
}

function OrderScene({ copy, share, ended }: SceneProps) {
  const height = 214;
  const rows: { readonly order: Order; readonly y: number; readonly title: string }[] = [
    { order: "authFirst", y: 14, title: copy.authFirst },
    { order: "limitFirst", y: 114, title: copy.limitFirst },
  ];
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {rows.map((row) => {
        const run = RECORDED.order[row.order];
        return (
          <g key={row.order}>
            <ChainRow
              copy={copy}
              y={row.y}
              title={row.title}
              names={orderChain(row.order)}
              trips={orderTrips(row.order, ORDER_SAMPLE.from, ORDER_SAMPLE.count)}
              share={share}
              counters={orderCounters(row.order)}
            />
            {ended ? (
              <Label
                x={WIDTH - 10}
                y={row.y + 76}
                anchor="end"
                size={9}
                weight={700}
                tone={run.aliceOk === WORKLOAD.alice ? "probe" : "block"}
              >
                {copy.orderOutcome(run.aliceOk, WORKLOAD.alice, run.limitCounted)}
              </Label>
            ) : null}
          </g>
        );
      })}
    </Diagram>
  );
}

function FalloffScene({ copy, share, ended }: SceneProps) {
  const height = 184;
  const { falloff } = RECORDED;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <ChainRow
        copy={copy}
        y={14}
        title={copy.noTerminal}
        names={["auth", "limit", "routes"]}
        trips={falloffTrips(false)}
        share={share}
        endSlot
      />
      <ChainRow
        copy={copy}
        y={104}
        title={copy.withTerminal}
        names={["auth", "limit", "routes", "notFound"]}
        trips={falloffTrips(true)}
        share={share}
      />
      {ended ? (
        <>
          <Label x={WIDTH - 10} y={80} anchor="end" size={9} weight={700} tone="fail">
            {copy.falloffNone(falloff.noTerminal.emptyBodies)}
          </Label>
          <Label x={WIDTH - 10} y={170} anchor="end" size={9} weight={700} tone="probe">
            {copy.falloffFound(falloff.notFound.status404)}
          </Label>
        </>
      ) : null}
    </Diagram>
  );
}

/* ---------- Chapter 5: cost per request by chain length ---------- */

const COST_ROWS = ["pass1", "pass4", "pass16", "rejectFirst16"] as const;

function CostScene({ copy, share, ended }: SceneProps) {
  const height = 160;
  const max = RECORDED.bench.pass16.ns;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {COST_ROWS.map((row, index) => {
        const y = 14 + index * 28;
        const { ns } = RECORDED.bench[row];
        const w = barWidth(ns, max, 170, share);
        const tone: Tone = row === "rejectFirst16" ? "probe" : "on";
        return (
          <g key={row}>
            <Label x={8} y={y + 7} anchor="start" size={8}>
              {copy.costRows[row]}
            </Label>
            <rect
              x={120}
              y={y}
              width={w}
              height={14}
              rx={2}
              fill={toneColor(tone)}
              fillOpacity={tone === "on" ? 0.75 : 0.3}
              stroke={toneColor(tone)}
              strokeWidth={0.8}
            />
            {ended ? (
              <Label x={120 + w + 5} y={y + 7.5} anchor="start" size={8} mono tone={tone}>
                {copy.ns(ns)}
              </Label>
            ) : null}
          </g>
        );
      })}
      {ended ? <Summary text={copy.costSummary} y={height - 14} tone="on" /> : null}
    </Diagram>
  );
}

/* ---------- Chapter 6: Caddy's directive order and route ---------- */

function CaddyScene({ copy, share, ended }: SceneProps) {
  const lit = litCount(2, share);
  const height = 190;
  const rows: {
    readonly y: number;
    readonly label: string;
    readonly chips: readonly string[];
    readonly shown: boolean;
  }[] = [
    { y: 18, label: copy.written, chips: ["respond", "basic_auth"], shown: true },
    { y: 70, label: copy.sorted, chips: RECORDED.caddy.sorted, shown: lit >= 1 },
    { y: 122, label: copy.literal, chips: RECORDED.caddy.literal, shown: lit >= 2 },
  ];
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      {rows.map((row, r) => (
        <g key={row.label}>
          <Label x={8} y={row.y} anchor="start" size={8.5} weight={700} tone="on">
            {row.label}
          </Label>
          {row.chips.map((chip, index) => {
            const x = 8 + index * 128;
            const early = r === 2 && chip === "static_response";
            return (
              <g key={chip}>
                {index > 0 ? (
                  <line
                    x1={x - 12}
                    y1={row.y + 24}
                    x2={x}
                    y2={row.y + 24}
                    stroke={row.shown ? INK : WIRE}
                    strokeWidth={1}
                  />
                ) : null}
                <Box
                  x={x}
                  y={row.y + 12}
                  w={116}
                  h={24}
                  role="gate"
                  dashed={!row.shown}
                  tone={row.shown && early ? "block" : undefined}
                >
                  <Label x={x + 58} y={row.y + 24} size={8} mono tone={row.shown ? "on" : "idle"}>
                    {row.shown ? chip : ""}
                  </Label>
                </Box>
              </g>
            );
          })}
        </g>
      ))}
      {ended ? <Summary text={copy.caddySummary} y={height - 12} tone="block" /> : null}
    </Diagram>
  );
}
