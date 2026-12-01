import { useRef, useState } from "react";
import { Link } from "react-router";

import { findPatternBySlug } from "@/entities/pattern/catalog";
import { COPY } from "@/entities/pattern/catalog/noisy-neighbor/copy";
import {
  CONFIG_NAMES,
  DEFAULT_PARAMS,
  NOISY,
  NoisyNeighborSimulation,
  TENANTS,
  THUMBNAIL_SCENARIO,
  TICK_MS,
  type SimulationParams,
  type Tenant,
} from "@/entities/pattern/catalog/noisy-neighbor/simulation";
import {
  laneDots,
  nextQueue,
  queueTones,
  rateOf,
  tenantTag,
  tenantViews,
} from "@/entities/pattern/catalog/noisy-neighbor/stage";
import { patternPath } from "@/entities/pattern/model/pattern";
import { useLocale } from "@/shared/i18n/locale";
import { Legend } from "@/shared/sim/charts";
import {
  Cells,
  Diagram,
  Label,
  Lane,
  loadWeight,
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
  InfoTip,
  RangeControl,
} from "@/shared/sim/panel";
import { toneColor, type Tone } from "@/shared/sim/palette";
import { PermitPool } from "@/shared/sim/permits";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** tenant-a turns noisy here, as in the card's scenario. */
const TRIGGER_MS = THUMBNAIL_SCENARIO.trigger.atMs;
/** A ChoiceControl header whose config name may shrink instead of leaving its column. */
const CHOICE_FIT = "[&_span[id]]:min-w-0";
const RELATED = ["bulkhead", "rate-limiting", "load-shedding"] as const;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Positions for one diagram size, in user units. */
interface Layout {
  readonly width: number;
  readonly height: number;
  /** Tenant rows: the first centre and the step between rows. */
  readonly rowTop: number;
  readonly rowStep: number;
  readonly tenant: { readonly x: number; readonly w: number; readonly h: number };
  readonly tenantFont: number;
  /** Right edges of the per-tenant columns: slowest reply, 429s. */
  readonly colLatency: number;
  readonly col429: number;
  readonly colFont: number;
  readonly colHeadY: number;
  /** Lane bends between the tenants and the queues. */
  readonly fanFrom: number;
  readonly fanTo: number;
  readonly queues: { readonly x: number; readonly w: number };
  /** Row height for 1, up to 8, and more queues. */
  readonly queueH: readonly [number, number, number];
  readonly merge: number;
  readonly server: Box;
  readonly pool: Box;
  readonly nodeFont: number;
  readonly glyphScale: number;
  readonly tagSize: number;
  readonly small: number;
  readonly caption: number;
  readonly value: number;
  /** Value centre and anchor. */
  readonly slowest: Point;
  readonly valueAnchor: "middle" | "start";
  readonly spec: readonly Point[];
  readonly specAnchor: "middle" | "end";
  readonly badgeR: number;
  readonly badges: readonly { at: Point; text: Point }[];
  readonly packetR: number;
  readonly short: boolean;
}

const WIDE: Layout = {
  width: 1000,
  height: 346,
  rowTop: 104,
  rowStep: 28,
  tenant: { x: 196, w: 92, h: 22 },
  tenantFont: 12,
  colLatency: 86,
  col429: 130,
  colFont: 12,
  colHeadY: 82,
  fanFrom: 262,
  fanTo: 410,
  queues: { x: 430, w: 290 },
  queueH: [24, 14, 8],
  merge: 770,
  server: { x: 860, y: 174, w: 132, h: 58 },
  pool: { x: 800, y: 210, w: 120, h: 30 },
  nodeFont: 14,
  glyphScale: 0.95,
  tagSize: 12,
  small: 13,
  caption: 13,
  value: 36,
  slowest: [24, 46],
  valueAnchor: "start",
  spec: [[575, 36]],
  specAnchor: "middle",
  badgeR: 11,
  badges: [
    { at: [270, 82], text: [286, 82] },
    { at: [444, 82], text: [460, 82] },
    { at: [808, 82], text: [824, 82] },
    { at: [24, 330], text: [40, 330] },
  ],
  packetR: 4,
  short: false,
};

const NARROW: Layout = {
  width: 400,
  height: 296,
  rowTop: 94,
  rowStep: 23,
  tenant: { x: 102, w: 54, h: 18 },
  tenantFont: 9,
  colLatency: 40,
  col429: 70,
  colFont: 10.5,
  colHeadY: 76,
  fanFrom: 134,
  fanTo: 176,
  queues: { x: 184, w: 112 },
  queueH: [16, 10, 6],
  merge: 312,
  server: { x: 356, y: 150, w: 72, h: 44 },
  pool: { x: 324, y: 186, w: 64, h: 18 },
  nodeFont: 10,
  glyphScale: 0.62,
  tagSize: 8,
  small: 10,
  caption: 10,
  value: 24,
  slowest: [8, 40],
  valueAnchor: "start",
  spec: [
    [392, 18],
    [392, 32],
  ],
  specAnchor: "end",
  badgeR: 8,
  badges: [
    { at: [114, 60], text: [126, 60] },
    { at: [222, 60], text: [234, 60] },
    { at: [312, 60], text: [324, 60] },
    { at: [16, 282], text: [28, 282] },
  ],
  packetR: 2.6,
  short: true,
};

/** The settings the controls change; each change restarts the run. */
type Settings = Pick<
  SimulationParams,
  "queues" | "handSize" | "queueLengthLimit" | "noisyPerSecond"
>;

const DEFAULT_SETTINGS: Settings = {
  queues: DEFAULT_PARAMS.queues,
  handSize: DEFAULT_PARAMS.handSize,
  queueLengthLimit: DEFAULT_PARAMS.queueLengthLimit,
  noisyPerSecond: DEFAULT_PARAMS.noisyPerSecond,
};

const newSim = (settings: Settings) =>
  new NoisyNeighborSimulation({ ...DEFAULT_PARAMS, ...settings });

/** Queue row centres: one queue in the middle of the tenant rows, more spread over them. */
function queueRows(L: Layout, count: number): number[] {
  const top = L.rowTop;
  const bottom = L.rowTop + L.rowStep * (TENANTS.length - 1);
  if (count <= 1) return [(top + bottom) / 2];
  return Array.from({ length: count }, (_, index) => top + ((bottom - top) * index) / (count - 1));
}

export function NoisyNeighborDemo() {
  const copy = COPY[useLocale()];
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  // The model is mutable; `frame` re-renders after each change to it.
  const [sim, setSim] = useState(() => newSim(DEFAULT_SETTINGS));
  const [, setFrame] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;
  const controlsRef = useRef<HTMLDivElement>(null);
  const isWideControls = useStageWidth(controlsRef) >= 1000;

  const phase = sim.phase();
  const status: StageStatus | null =
    phase === "steady"
      ? { text: copy.status.steady(copy.latency(Math.max(0, TRIGGER_MS - sim.now))) }
      : phase === "spreading"
        ? { text: copy.status.spreading, tone: "fail" }
        : { text: copy.status.contained, tone: "block" };

  // The model moves in whole 10 ms ticks; frames are shorter, so carry the remainder. tenant-a
  // turns noisy at TRIGGER_MS, as in the card's scenario.
  const carry = useRef(0);
  useStageClock(
    (ms) => {
      carry.current += ms;
      while (carry.current >= TICK_MS - 1e-9) {
        carry.current -= TICK_MS;
        sim.advance(TICK_MS);
        if (sim.triggeredAt === null && sim.now >= TRIGGER_MS - 1e-9) sim.fire();
      }
      setFrame((frame) => frame + 1);
    },
    sim.now,
    status,
  );

  const restart = (change: Partial<Settings>) => {
    const next = { ...settings, ...change };
    next.handSize = Math.min(next.handSize, next.queues);
    setSettings(next);
    carry.current = 0;
    setSim(newSim(next));
  };

  const L = narrow ? NARROW : WIDE;
  const params = sim.params;
  const hands = sim.hands();
  const queues = sim.queueViews();
  const seats = sim.seats();
  const tenants = tenantViews(sim);
  const rows = queueRows(L, queues.length);
  const queueH = L.queueH[queues.length <= 1 ? 0 : queues.length <= 8 ? 1 : 2];
  const tenantY = (index: number) => L.rowTop + L.rowStep * index;
  const tenantRight = L.tenant.x + L.tenant.w / 2;
  const triggered = sim.triggeredAt !== null;

  const quiet = tenants.filter((view) => view.tenant !== NOISY);
  const slowest = Math.max(0, ...quiet.map((view) => view.maxLatencyMs));
  const quietRejected = quiet.reduce((total, view) => total + view.rejected, 0);
  const longest = Math.max(0, ...queues.map((queue) => queue.waiting.length));
  const anyWaiting = longest > 0;

  /** The lane from a tenant's row to one of its queues. */
  const fan = (index: number, queue: number): Point[] => [
    [tenantRight, tenantY(index)],
    [L.fanFrom, tenantY(index)],
    [L.fanTo, rows[queue] ?? 0],
    [L.queues.x, rows[queue] ?? 0],
  ];
  const serverLeft = L.server.x - L.server.w / 2;
  const toServer = (queue: number): Point[] => [
    [L.queues.x + L.queues.w, rows[queue] ?? 0],
    [L.merge, L.server.y],
  ];

  const steps: { tone: Tone; text: string }[] = [
    {
      tone: triggered ? "block" : "idle",
      text: copy.steps.noisy(rateOf(sim, NOISY)),
    },
    {
      tone: longest >= params.queueLengthLimit ? "block" : anyWaiting ? "on" : "idle",
      text: (L.short ? copy.steps.queueShort : copy.steps.queue)(longest, params.queueLengthLimit),
    },
    {
      tone:
        seats.length >= params.concurrencyLimit && anyWaiting
          ? "block"
          : seats.length > 0
            ? "on"
            : "idle",
      text: copy.steps.seats(seats.length, params.concurrencyLimit),
    },
    {
      tone: quietRejected > 0 ? "fail" : "idle",
      text: copy.steps.others(quietRejected),
    },
  ];

  const specLines = narrow
    ? [
        `${CONFIG_NAMES.queues} ${params.queues}  ${CONFIG_NAMES.handSize} ${params.handSize}`,
        `${CONFIG_NAMES.queueLengthLimit} ${params.queueLengthLimit}`,
      ]
    : [
        `${CONFIG_NAMES.queues} ${params.queues}  ${CONFIG_NAMES.handSize} ${params.handSize}  ${CONFIG_NAMES.queueLengthLimit} ${params.queueLengthLimit}`,
      ];

  // The caption above the value, drawn apart from ValueLabel so it clears it.
  const above = L.value * 0.77 + L.caption * 0.7;

  return (
    <section aria-label={copy.title} className="grid w-full gap-3 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[960px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Each tenant's hand: one lane to every queue it may join */}
          {TENANTS.map((tenant, index) =>
            (hands[tenant] ?? []).map((queue) => {
              const noisy = tenant === NOISY && triggered;
              return (
                <Lane
                  key={`${tenant}${queue}`}
                  points={fan(index, queue)}
                  tone={noisy ? "block" : tenants[index]?.rejectedNow ? "fail" : "idle"}
                  weight={noisy ? loadWeight(rateOf(sim, NOISY), 40, 1.6, narrow ? 2.6 : 3.4) : 1.1}
                  arrow={false}
                />
              );
            }),
          )}
          {queues.map((queue) => (
            <Lane
              key={queue.index}
              points={toServer(queue.index)}
              tone={queue.waiting.length > 0 ? "on" : "idle"}
              weight={1.1}
              arrow={false}
            />
          ))}
          <Lane
            points={[
              [L.merge, L.server.y],
              [serverLeft, L.server.y],
            ]}
            tone={seats.length > 0 ? "on" : "idle"}
            weight={1.6}
          />

          {/* Requests on their way to the queue they would join now */}
          {TENANTS.map((tenant, index) => {
            const hand = hands[tenant] ?? [];
            const noisy = tenant === NOISY && triggered;
            const lanes = noisy ? hand : [nextQueue(hand, queues)];
            return laneDots(rateOf(sim, tenant), sim.now + index * 113).map((t, dot) => (
              <Packet
                key={`${tenant}${dot}`}
                points={fan(index, lanes[dot % lanes.length] ?? 0)}
                t={t}
                tone={noisy ? "block" : "on"}
                r={L.packetR}
              />
            ));
          })}

          {/* Queues: one cell per waiting request, up to queueLengthLimit */}
          {queues.map((queue) => {
            const y = rows[queue.index] ?? 0;
            const full = queue.waiting.length >= params.queueLengthLimit;
            return (
              <g key={queue.index}>
                <Cells
                  x={L.queues.x}
                  y={y - queueH / 2}
                  w={L.queues.w}
                  h={queueH}
                  slots={params.queueLengthLimit}
                  gap={params.queueLengthLimit > 30 ? 1 : 2}
                  tones={queueTones(queue)}
                />
                {full ? (
                  <rect
                    x={L.queues.x - 2}
                    y={y - queueH / 2 - 2}
                    width={L.queues.w + 4}
                    height={queueH + 4}
                    rx={3}
                    fill="none"
                    stroke={toneColor("block")}
                    strokeWidth={1.4}
                  />
                ) : null}
              </g>
            );
          })}

          {/* Tenants and what each has seen so far */}
          <Label x={L.colLatency} y={L.colHeadY} anchor="end" size={L.colFont - 1.5}>
            {copy.colLatency}
          </Label>
          <Label x={L.col429} y={L.colHeadY} anchor="end" size={L.colFont - 1.5}>
            {copy.col429}
          </Label>
          {tenants.map((view, index) => {
            const y = tenantY(index);
            const noisy = view.tenant === NOISY;
            const hurt: Tone = noisy ? "block" : "fail";
            return (
              <g key={view.tenant}>
                <Node
                  x={L.tenant.x}
                  y={y}
                  w={L.tenant.w}
                  h={L.tenant.h}
                  radius={L.tenant.h / 3}
                  role="client"
                  {...(noisy && triggered
                    ? { tone: "block" as const }
                    : !noisy && view.rejectedNow
                      ? { tone: "fail" as const }
                      : {})}
                />
                <Label x={L.tenant.x} y={y} size={L.tenantFont} weight={600} tone="on" mono>
                  {view.tenant}
                </Label>
                <Label
                  x={L.colLatency}
                  y={y}
                  anchor="end"
                  size={L.colFont}
                  weight={view.maxLatencyMs > 3 * params.serviceMs ? 650 : 400}
                  tone={view.maxLatencyMs > 3 * params.serviceMs ? hurt : "idle"}
                  mono
                >
                  {view.maxLatencyMs > 0 ? copy.latency(view.maxLatencyMs) : "-"}
                </Label>
                <Label
                  x={L.col429}
                  y={y}
                  anchor="end"
                  size={L.colFont}
                  weight={view.rejected > 0 ? 650 : 400}
                  tone={view.rejected > 0 ? hurt : "idle"}
                  mono
                >
                  {view.rejected}
                </Label>
              </g>
            );
          })}

          {/* Server and its seats */}
          <Node
            {...L.server}
            role="service"
            glyph="service"
            label={copy.server}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />
          <PermitPool
            {...L.pool}
            size={params.concurrencyLimit}
            pad={narrow ? 2.5 : 4}
            gap={narrow ? 2 : 3}
            tagSize={L.tagSize}
            permits={seats.map((tenant: Tenant) => ({
              tone: tenant === NOISY ? "block" : "on",
              tag: tenantTag(tenant),
            }))}
            {...(seats.length >= params.concurrencyLimit && anyWaiting
              ? { tone: "block" as const }
              : {})}
          />

          {/* The queuing settings */}
          {specLines.map((text, index) => (
            <Label
              key={index}
              x={L.spec[index]?.[0] ?? 0}
              y={L.spec[index]?.[1] ?? 0}
              anchor={L.specAnchor}
              size={L.small - 1}
              weight={500}
              mono
            >
              <tspan style={{ whiteSpace: "pre" }}>{text}</tspan>
            </Label>
          ))}

          {/* Quiet tenants: the slowest reply so far */}
          <Label x={L.slowest[0]} y={L.slowest[1] - above} anchor={L.valueAnchor} size={L.caption}>
            {copy.slowest}
          </Label>
          <ValueLabel
            x={L.slowest[0]}
            y={L.slowest[1]}
            size={L.value}
            anchor={L.valueAnchor}
            value={slowest > 0 ? copy.latency(slowest) : "-"}
            tone={slowest > 3 * params.serviceMs ? "fail" : "on"}
          />

          {/* Step badges with their text */}
          {steps.map((item, index) => {
            const at = L.badges[index];
            if (!at) return null;
            return (
              <g key={index}>
                <StepBadge x={at.at[0]} y={at.at[1]} n={index + 1} tone={item.tone} r={L.badgeR} />
                <Label
                  x={at.text[0]}
                  y={at.text[1]}
                  anchor="start"
                  size={L.small}
                  weight={item.tone === "idle" ? 400 : 600}
                  tone={item.tone}
                >
                  {item.text}
                </Label>
              </g>
            );
          })}
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Legend
            items={[
              { label: copy.legendNoisy, tone: "block", shape: "box" },
              { label: copy.legendQuiet, tone: "on", shape: "box" },
              { label: copy.legendRejected, tone: "fail", shape: "box" },
            ]}
          />
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
            {copy.modelSpec(
              TENANTS.length,
              params.perTenantPerSecond,
              params.concurrencyLimit,
              params.serviceMs,
            )}
            <InfoTip text={copy.modelTip} />
          </span>
        </div>

        <div ref={controlsRef} className="mt-4 border-t border-slate-300/70 pt-4">
          <ControlColumns
            template={
              isWideControls ? "minmax(0, 2.4fr) minmax(0, 1fr)" : "minmax(0, 1.4fr) minmax(0, 1fr)"
            }
          >
            <ControlColumn
              title={copy.queuingTitle}
              restarts
              tip={copy.queuingTip}
              className={CHOICE_FIT}
            >
              <div
                className={`grid gap-x-6 gap-y-3 ${isWideControls ? "grid-cols-3" : "grid-cols-1"}`}
              >
                <ChoiceControl
                  label={copy.queues}
                  param={CONFIG_NAMES.queues}
                  tip={copy.queuesTip}
                  value={settings.queues}
                  options={[1, 8, 16].map((value) => ({ value, label: String(value) }))}
                  onChange={(value) =>
                    restart({
                      queues: value,
                      // One queue forces a hand of one; leaving it, deal the config example's 2.
                      ...(settings.queues === 1 && value > 1 ? { handSize: 2 } : {}),
                    })
                  }
                />
                <ChoiceControl
                  label={copy.handSize}
                  param={CONFIG_NAMES.handSize}
                  tip={copy.handSizeTip}
                  value={settings.handSize}
                  options={[1, 2, 4]
                    .filter((value) => value <= settings.queues)
                    .map((value) => ({ value, label: String(value) }))}
                  onChange={(value) => restart({ handSize: value })}
                />
                <ChoiceControl
                  label={copy.queueLength}
                  param={CONFIG_NAMES.queueLengthLimit}
                  tip={copy.queueLengthTip}
                  value={settings.queueLengthLimit}
                  options={[10, 25, 50].map((value) => ({ value, label: String(value) }))}
                  onChange={(value) => restart({ queueLengthLimit: value })}
                />
              </div>
            </ControlColumn>
            <ControlColumn title={copy.noisyTitle} restarts>
              <RangeControl
                label={copy.noisyRate}
                tip={copy.noisyRateTip}
                value={settings.noisyPerSecond}
                min={10}
                max={100}
                step={10}
                format={copy.perSecond}
                onChange={(noisyPerSecond) => restart({ noisyPerSecond })}
              />
            </ControlColumn>
          </ControlColumns>
          <p className="mt-5 inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-500">
            <span>{copy.related}</span>
            {RELATED.map((slug) => {
              const entry = findPatternBySlug(slug);
              return entry ? (
                <Link
                  key={slug}
                  to={patternPath(entry)}
                  className="text-slate-800 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-800"
                >
                  {copy.links[slug]}
                </Link>
              ) : null;
            })}
          </p>
        </div>
      </div>
    </section>
  );
}
