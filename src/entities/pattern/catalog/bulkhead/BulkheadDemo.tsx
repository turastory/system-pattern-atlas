import { useRef, useState } from "react";

import { COPY } from "@/entities/pattern/catalog/bulkhead/copy";
import {
  CONFIG_NAMES,
  DEPENDENCIES,
  THUMBNAIL_SCENARIO,
  TICK_MS,
  type BulkheadSimulation,
  type Dependency,
  type SimulationParams,
} from "@/entities/pattern/catalog/bulkhead/simulation";
import {
  callPackets,
  faultAt,
  FIRST_SLOWDOWN,
  FLASH_MS,
  heldCalls,
  History,
  HISTORY_BUCKETS,
  newRuns,
  permitOf,
  recentCount,
  SLOWDOWN_MS,
  type HeldCall,
  type Runs,
  type Slowdown,
} from "@/entities/pattern/catalog/bulkhead/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Legend, LineStrip, StripAxis } from "@/shared/sim/charts";
import { Diagram, Label, Lane, Node, Packet, StepBadge, ValueLabel } from "@/shared/sim/diagram";
import { pointAt, type Point } from "@/shared/sim/geometry";
import {
  ActionButton,
  ControlColumn,
  ControlColumns,
  InfoTip,
  RangeControl,
} from "@/shared/sim/panel";
import type { Tone } from "@/shared/sim/palette";
import { PermitPool } from "@/shared/sim/permits";
import { SlotTracker } from "@/shared/sim/slots";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** The application.yml pools and the thumbnail's load: 20 shared or 10 per dependency. */
const DEFAULT_PARAMS: SimulationParams = THUMBNAIL_SCENARIO.base;
const STRIP_MAX = 5;

type RunId = keyof Runs;
type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };

/** One run's panel, in units relative to the panel's top. */
interface PanelLayout {
  readonly title: Point;
  readonly titleSize: number;
  readonly rows: Record<Dependency, number>;
  readonly service: Box;
  readonly pools: { readonly shared: Box; readonly split: Record<Dependency, Box> };
  readonly request: Record<RunId, Record<Dependency, readonly Point[]>>;
  readonly call: Record<RunId, Record<Dependency, readonly Point[]>>;
  readonly dependency: { readonly x: number; readonly w: number; readonly h: number };
  readonly valueX: number;
  readonly valueSize: number;
  readonly showTimeouts: boolean;
}

interface Layout {
  readonly width: number;
  readonly panelH: number;
  readonly gap: number;
  readonly panel: PanelLayout;
  readonly caption: number;
  readonly small: number;
  readonly nodeFont: number;
  /** Dependency names in mono. */
  readonly depFont: number;
  readonly glyphScale: number;
  readonly packetR: number;
  readonly badgeR: number;
  readonly tagSize: number;
}

function sharedLanes(
  svcRight: number,
  poolLeft: number,
  poolRight: number,
  depLeft: number,
  cy: number,
  rows: Record<Dependency, number>,
) {
  const bend = (poolRight + depLeft) / 2;
  return {
    request: {
      inventory: [
        [svcRight, cy - 12],
        [poolLeft, cy - 12],
      ],
      pricing: [
        [svcRight, cy + 12],
        [poolLeft, cy + 12],
      ],
    },
    call: {
      inventory: [
        [poolRight, cy - 12],
        [bend, rows.inventory],
        [depLeft, rows.inventory],
      ],
      pricing: [
        [poolRight, cy + 12],
        [bend, rows.pricing],
        [depLeft, rows.pricing],
      ],
    },
  } satisfies Record<string, Record<Dependency, Point[]>>;
}

function splitLanes(
  svcRight: number,
  poolLeft: number,
  poolRight: number,
  depLeft: number,
  cy: number,
  rows: Record<Dependency, number>,
) {
  const bend = svcRight + (poolLeft - svcRight) * 0.5;
  return {
    request: {
      inventory: [
        [svcRight, cy - 12],
        [bend, rows.inventory],
        [poolLeft, rows.inventory],
      ],
      pricing: [
        [svcRight, cy + 12],
        [bend, rows.pricing],
        [poolLeft, rows.pricing],
      ],
    },
    call: {
      inventory: [
        [poolRight, rows.inventory],
        [depLeft, rows.inventory],
      ],
      pricing: [
        [poolRight, rows.pricing],
        [depLeft, rows.pricing],
      ],
    },
  } satisfies Record<string, Record<Dependency, Point[]>>;
}

function panelLayout(spec: {
  title: Point;
  titleSize: number;
  rows: Record<Dependency, number>;
  service: Box;
  pool: { x: number; w: number; sharedH: number; splitH: number };
  dependency: { x: number; w: number; h: number };
  valueX: number;
  valueSize: number;
  showTimeouts: boolean;
}): PanelLayout {
  const { rows, service, pool, dependency } = spec;
  const cy = (rows.inventory + rows.pricing) / 2;
  const svcRight = service.x + service.w / 2;
  const poolRight = pool.x + pool.w;
  const depLeft = dependency.x - dependency.w / 2;
  const shared = sharedLanes(svcRight, pool.x, poolRight, depLeft, cy, rows);
  const split = splitLanes(svcRight, pool.x, poolRight, depLeft, cy, rows);
  const splitBox = (y: number): Box => ({
    x: pool.x,
    y: y - pool.splitH / 2,
    w: pool.w,
    h: pool.splitH,
  });
  return {
    title: spec.title,
    titleSize: spec.titleSize,
    rows,
    service,
    pools: {
      shared: { x: pool.x, y: cy - pool.sharedH / 2, w: pool.w, h: pool.sharedH },
      split: { inventory: splitBox(rows.inventory), pricing: splitBox(rows.pricing) },
    },
    request: { shared: shared.request, split: split.request },
    call: { shared: shared.call, split: split.call },
    dependency,
    valueX: spec.valueX,
    valueSize: spec.valueSize,
    showTimeouts: spec.showTimeouts,
  };
}

const WIDE: Layout = {
  width: 1000,
  panelH: 164,
  gap: 10,
  panel: panelLayout({
    title: [16, 18],
    titleSize: 14,
    rows: { inventory: 62, pricing: 128 },
    service: { x: 84, y: 95, w: 112, h: 66 },
    pool: { x: 270, w: 320, sharedH: 66, splitH: 34 },
    dependency: { x: 790, w: 120, h: 44 },
    valueX: 868,
    valueSize: 30,
    showTimeouts: true,
  }),
  caption: 13,
  small: 11.5,
  nodeFont: 14,
  depFont: 14,
  glyphScale: 0.95,
  packetR: 5,
  badgeR: 10,
  tagSize: 11,
};

const NARROW: Layout = {
  width: 400,
  panelH: 176,
  gap: 8,
  panel: panelLayout({
    title: [6, 16],
    titleSize: 13,
    rows: { inventory: 66, pricing: 136 },
    service: { x: 33, y: 101, w: 58, h: 62 },
    pool: { x: 96, w: 156, sharedH: 66, splitH: 34 },
    dependency: { x: 314, w: 72, h: 40 },
    valueX: 354,
    valueSize: 22,
    showTimeouts: false,
  }),
  caption: 11,
  small: 9.5,
  nodeFont: 11,
  depFont: 10,
  glyphScale: 0.7,
  packetR: 3.5,
  badgeR: 8,
  tagSize: 8.5,
};

function newRun(params: SimulationParams) {
  const runs = newRuns(params);
  return {
    runs,
    trackers: {
      shared: { shared: new SlotTracker<HeldCall>(params.shared.maxConcurrentCalls) },
      split: Object.fromEntries(
        DEPENDENCIES.map((d) => [
          d,
          new SlotTracker<HeldCall>(params.perDependency[d].maxConcurrentCalls),
        ]),
      ),
    } as Record<RunId, Record<string, SlotTracker<HeldCall>>>,
    history: new History(),
  };
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

export function BulkheadDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState(DEFAULT_PARAMS);
  const [slowLatencyMs, setSlowLatencyMs] = useState(FIRST_SLOWDOWN.latencyMs);
  const [slowWindow, setSlowWindow] = useState<Pick<Slowdown, "from" | "until">>(FIRST_SLOWDOWN);
  // The models are mutable; `frame` re-renders after each change to them.
  const [run, setRun] = useState(() => newRun(DEFAULT_PARAMS));
  const [, setFrame] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const carry = useRef(0);
  const narrow = useStageWidth(diagramRef) < 640;
  const { runs, trackers, history } = run;
  const now = runs.shared.now;
  const slowdown: Slowdown = { ...slowWindow, latencyMs: slowLatencyMs };
  const slow = faultAt(slowdown, now).slow !== null;

  const status: StageStatus | null = slow
    ? { text: copy.status.slow(seconds(slowWindow.until - now)), tone: "fail" }
    : null;

  // The model steps in 10 ms ticks: carry the rest of short frames, and set the fault per tick
  // so a slowdown starts and ends on time.
  useStageClock(
    (ms) => {
      carry.current += ms;
      while (carry.current >= TICK_MS) {
        carry.current -= TICK_MS;
        const fault = faultAt(slowdown, runs.shared.now);
        runs.shared.advance(TICK_MS, fault);
        runs.split.advance(TICK_MS, fault);
        history.record(runs.shared, runs.split, fault.slow !== null);
      }
      for (const id of ["shared", "split"] as const) {
        for (const [pool, tracker] of Object.entries(trackers[id])) {
          tracker.update(heldCalls(runs[id], pool));
        }
      }
      setFrame((frame) => frame + 1);
    },
    now,
    status,
  );

  /** Pool sizes, waits and the timeout shape every call from its start: restart both runs. */
  const restart = (next: SimulationParams) => {
    setParams(next);
    setRun(newRun(next));
    carry.current = 0;
    setSlowWindow(FIRST_SLOWDOWN);
  };
  const setSplitSize = (size: number) =>
    restart({
      ...params,
      perDependency: {
        inventory: { ...params.perDependency.inventory, maxConcurrentCalls: size },
        pricing: { ...params.perDependency.pricing, maxConcurrentCalls: size },
      },
    });
  const setWait = (waitMs: number) =>
    restart({
      ...params,
      shared: { ...params.shared, maxWaitDurationMs: waitMs },
      perDependency: {
        inventory: { ...params.perDependency.inventory, maxWaitDurationMs: waitMs },
        pricing: { ...params.perDependency.pricing, maxWaitDurationMs: waitMs },
      },
    });

  const L = narrow ? NARROW : WIDE;
  const height = L.panelH * 2 + L.gap;

  const buckets = history.buckets;
  const pad = HISTORY_BUCKETS - buckets.length;
  const padded = <T,>(values: T[], empty: T) => [...Array<T>(pad).fill(empty), ...values];

  return (
    <section aria-label={copy.title} className="grid w-full gap-3 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[960px]">
        <Diagram width={L.width} height={height} title={copy.title}>
          <line
            x1={0}
            x2={L.width}
            y1={L.panelH + L.gap / 2}
            y2={L.panelH + L.gap / 2}
            stroke="var(--color-stage-grid, #d9dad6)"
            strokeWidth={1}
          />
          {(["shared", "split"] as const).map((id, index) => (
            <g key={id} transform={`translate(0 ${index * (L.panelH + L.gap)})`}>
              <RunPanel
                id={id}
                sim={runs[id]}
                trackers={trackers[id]}
                layout={L}
                labelled={index === 0 && !narrow}
                slow={slow}
              />
            </g>
          ))}
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <span className="text-[12px] font-medium text-slate-500">{copy.stripTitle}</span>
          <Legend
            items={[
              { label: copy.legendShared, tone: "block", shape: "line" },
              { label: copy.legendSplit, tone: "on", shape: "dashed" },
              { label: copy.legendSlow, tone: "fail" },
            ]}
          />
        </div>
        <div className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-2">
          <StripAxis top={STRIP_MAX} height={narrow ? 32 : 38} />
          <LineStrip
            title={copy.stripTitle}
            max={STRIP_MAX}
            height={narrow ? 32 : 38}
            series={[
              {
                values: padded(
                  buckets.map((b) => b.split),
                  0,
                ),
                tone: "on",
                dashed: true,
              },
              {
                values: padded(
                  buckets.map((b) => b.shared),
                  0,
                ),
                tone: "block",
                weight: 2,
              },
            ]}
            shade={padded(
              buckets.map((b) => (b.slow ? ("fail" as const) : undefined)),
              undefined,
            )}
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <Legend
            items={[
              { label: copy.legendHeld, tone: "on" },
              { label: copy.legendStuck, tone: "fail" },
            ]}
          />
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
            {copy.modelSpec}
            <InfoTip text={copy.modelTip} />
          </span>
        </div>

        <div className="mt-4 border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0, 52fr) minmax(0, 20fr) minmax(0, 28fr)">
            <ControlColumn title={copy.bulkheadTitle} restarts>
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                <RangeControl
                  label={copy.sharedSize}
                  param={CONFIG_NAMES.maxConcurrentCalls}
                  tip={copy.sharedSizeTip}
                  value={params.shared.maxConcurrentCalls}
                  min={10}
                  max={40}
                  step={2}
                  onChange={(value) =>
                    restart({ ...params, shared: { ...params.shared, maxConcurrentCalls: value } })
                  }
                />
                <RangeControl
                  label={copy.splitSize}
                  param={CONFIG_NAMES.maxConcurrentCalls}
                  tip={copy.splitSizeTip}
                  value={params.perDependency.inventory.maxConcurrentCalls}
                  min={5}
                  max={20}
                  onChange={setSplitSize}
                />
                <RangeControl
                  label={copy.wait}
                  param={CONFIG_NAMES.maxWaitDurationMs}
                  tip={copy.waitTip}
                  value={params.shared.maxWaitDurationMs}
                  min={0}
                  max={1000}
                  step={100}
                  format={(value) => (value === 0 ? copy.instant : `${value}ms`)}
                  onChange={setWait}
                />
              </div>
            </ControlColumn>
            <ControlColumn title={copy.clientTitle} restarts>
              <RangeControl
                label={copy.timeout}
                tip={copy.timeoutTip}
                value={params.timeoutMs}
                min={500}
                max={3000}
                step={250}
                format={(value) => `${value}ms`}
                onChange={(value) => restart({ ...params, timeoutMs: value })}
              />
            </ControlColumn>
            <ControlColumn title={copy.faultTitle} className="max-sm:order-first">
              <RangeControl
                label={copy.slowLatency}
                tip={copy.slowLatencyTip}
                value={slowLatencyMs}
                min={250}
                max={3000}
                step={250}
                format={(value) => `${value}ms`}
                onChange={setSlowLatencyMs}
              />
              <ActionButton
                tone="fail"
                disabled={slow}
                onClick={() => setSlowWindow({ from: now, until: now + SLOWDOWN_MS })}
              >
                {copy.slowDown(SLOWDOWN_MS / 1000)}
              </ActionButton>
            </ControlColumn>
          </ControlColumns>
        </div>
      </div>
    </section>
  );
}

/** One run: the service, its pool or pools, the two dependencies and their counts. */
function RunPanel({
  id,
  sim,
  trackers,
  layout: L,
  labelled,
  slow,
}: {
  readonly id: RunId;
  readonly sim: BulkheadSimulation;
  readonly trackers: Record<string, SlotTracker<HeldCall>>;
  readonly layout: Layout;
  readonly labelled: boolean;
  readonly slow: boolean;
}) {
  const copy = COPY[useLocale()];
  const P = L.panel;
  const { now } = sim;
  const packets = callPackets(sim);
  const flashRejected = (d: Dependency) => recentCount(sim, d, "rejected", FLASH_MS) > 0;
  const flashTimeout = recentCount(sim, "inventory", "timeout", FLASH_MS) > 0;
  const anyRejected = DEPENDENCIES.some(flashRejected);
  const pools = sim.poolViews;
  const requestLanes = P.request[id];
  const callLanes = P.call[id];

  const laneTone = (d: Dependency): { request: Tone; call: Tone } => ({
    request: flashRejected(d) ? "block" : "on",
    call: d === "inventory" && slow ? "fail" : "on",
  });

  const badgeAt = (points: readonly Point[], t: number) => pointAt(points, t);
  const acquire = badgeAt(requestLanes.inventory, 0.35);
  const call = badgeAt(callLanes.inventory, 0.62);
  const reject = badgeAt(requestLanes.pricing, 0.65);
  const pricingRejected = sim.counters.pricing.rejected;

  return (
    <g>
      <Label x={P.title[0]} y={P.title[1]} anchor="start" size={P.titleSize} weight={650} tone="on">
        {copy.runs[id]}
      </Label>

      {/* Lanes */}
      {DEPENDENCIES.map((d) => (
        <g key={d}>
          <Lane points={requestLanes[d]} tone={laneTone(d).request} />
          <Lane points={callLanes[d]} tone={laneTone(d).call} />
        </g>
      ))}

      {/* Nodes */}
      <Node
        {...P.service}
        role="service"
        glyph="service"
        label={copy.service}
        fontSize={L.nodeFont}
        glyphScale={L.glyphScale}
      />
      {pools.map((pool) => {
        const box =
          pool.name === "shared" ? P.pools.shared : P.pools.split[pool.name as Dependency];
        const size = pool.config.maxConcurrentCalls;
        const used = pool.running.length;
        const full = used >= size;
        const tracker = trackers[pool.name];
        const rejecting =
          pool.name === "shared" ? anyRejected : flashRejected(pool.name as Dependency);
        const captionY = box.y - L.small * 0.9;
        return (
          <g key={pool.name}>
            <PermitPool
              {...box}
              size={size}
              rows={pool.name === "shared" ? 2 : 1}
              permits={tracker?.holders.map((holder) => permitOf(holder, now)) ?? []}
              tagSize={L.tagSize}
              pad={L === NARROW ? 4 : 6}
              gap={size > 24 ? 2 : 3}
              {...(rejecting ? { tone: "block" as const } : {})}
            />
            <Label x={box.x} y={captionY} anchor="start" size={L.small} mono>
              {pool.name === "shared" ? CONFIG_NAMES.maxConcurrentCalls : pool.name}
            </Label>
            {pool.waiting.length > 0 ? (
              <Label
                x={box.x + box.w - (L === NARROW ? 34 : 52)}
                y={captionY}
                anchor="end"
                size={L.small}
                weight={600}
                tone="block"
                mono
              >
                {copy.waiting(pool.waiting.length)}
              </Label>
            ) : null}
            <Label
              x={box.x + box.w}
              y={captionY}
              anchor="end"
              size={L.caption}
              weight={650}
              tone={full ? "block" : "on"}
              mono
            >
              {copy.inUse(used, size)}
            </Label>
          </g>
        );
      })}
      {DEPENDENCIES.map((d) => {
        const isSlow = d === "inventory" && slow;
        const y = P.rows[d];
        return (
          <g key={d}>
            <Node
              x={P.dependency.x}
              y={y}
              w={P.dependency.w}
              h={P.dependency.h}
              role="service"
              {...(isSlow
                ? { tone: "fail" as const }
                : flashRejected(d)
                  ? { tone: "block" as const }
                  : {})}
              radius={10}
            />
            <Label x={P.dependency.x} y={y} size={L.depFont} weight={600} tone="on" mono>
              {d}
            </Label>
            {isSlow ? (
              <Label
                x={P.dependency.x}
                y={y - P.dependency.h / 2 - L.small * 0.8}
                size={L.small}
                weight={650}
                tone="fail"
              >
                {copy.slow}
              </Label>
            ) : null}
          </g>
        );
      })}

      {/* Packets */}
      {packets.map((packet) => (
        <Packet
          key={packet.key}
          points={(packet.lane === "request" ? requestLanes : callLanes)[packet.dependency]}
          t={packet.t}
          tone={packet.tone}
          r={L.packetR}
          {...(packet.mark ? { mark: packet.mark } : {})}
        />
      ))}

      {/* Step badges over the packets */}
      <StepBadge
        x={acquire[0]}
        y={acquire[1]}
        n={1}
        r={L.badgeR}
        tone={packets.some((p) => p.lane === "request" && p.tone === "on") ? "on" : "idle"}
        {...(labelled ? { label: copy.steps.acquire, labelAt: "above" as const } : {})}
      />
      <StepBadge
        x={call[0]}
        y={call[1]}
        n={2}
        r={L.badgeR}
        tone={flashTimeout ? "fail" : packets.some((p) => p.lane === "call") ? "on" : "idle"}
        {...(labelled ? { label: copy.steps.call, labelAt: "above" as const } : {})}
      />
      <StepBadge
        x={reject[0]}
        y={reject[1]}
        n={3}
        r={L.badgeR}
        tone={flashRejected("pricing") ? "block" : "idle"}
        {...(labelled ? { label: copy.steps.reject, labelAt: "below" as const } : {})}
      />

      {/* Counts next to the dependencies; pricing's rejections are the point */}
      <ValueLabel
        x={P.valueX}
        y={P.rows.pricing + L.panel.valueSize * 0.22}
        size={P.valueSize}
        captionSize={L.small}
        caption={L === NARROW ? copy.rejectedShort : copy.pricingRejected}
        anchor="start"
        value={pricingRejected}
        tone={pricingRejected > 0 ? "block" : "on"}
      />
      {P.showTimeouts ? (
        <Label
          x={P.valueX}
          y={P.rows.inventory - L.small * 0.7}
          anchor="start"
          size={L.small}
          weight={500}
          tone={sim.counters.inventory.rejected > 0 ? "block" : "idle"}
          mono
        >
          {copy.rejectedCount(sim.counters.inventory.rejected)}
        </Label>
      ) : (
        <ValueLabel
          x={P.valueX}
          y={P.rows.inventory + 6}
          size={14}
          captionSize={L.small}
          caption={copy.rejectedShort}
          anchor="start"
          value={sim.counters.inventory.rejected}
          tone={sim.counters.inventory.rejected > 0 ? "block" : "on"}
        />
      )}
      {P.showTimeouts ? (
        <Label
          x={P.valueX}
          y={P.rows.inventory + L.small * 0.8}
          anchor="start"
          size={L.small}
          weight={500}
          tone={sim.counters.inventory.timeout > 0 ? "fail" : "idle"}
          mono
        >
          {copy.timeoutCount(sim.counters.inventory.timeout)}
        </Label>
      ) : null}
    </g>
  );
}
