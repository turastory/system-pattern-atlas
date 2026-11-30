import { useRef, useState } from "react";

import { COPY } from "@/entities/pattern/catalog/retry-storm/copy";
import {
  BACKOFF,
  BUCKET_MS,
  BUDGET,
  QUEUE_LIMIT,
  RetryStormSimulation,
  TICK_MS,
  type RetryAt,
  type SimulationParams,
} from "@/entities/pattern/catalog/retry-storm/simulation";
import {
  chartMax,
  hopDots,
  hopRates,
  hopTone,
  perSecond,
  phase,
  queueCells,
  recentBuckets,
  userFailureCell,
} from "@/entities/pattern/catalog/retry-storm/stage";
import { useLocale } from "@/shared/i18n/locale";
import { BandRow, Legend, LineStrip, StripAxis } from "@/shared/sim/charts";
import {
  Cells,
  Diagram,
  Label,
  Lane,
  loadWeight,
  LoopMark,
  Node,
  Packet,
  ValueLabel,
} from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import {
  ActionButton,
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  InfoTip,
  RangeControl,
  SwitchControl,
} from "@/shared/sim/panel";
import type { Tone } from "@/shared/sim/palette";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

const CAPACITY = 100;
const INCIDENT_MS = 3000;
const CHART_BUCKETS = 60; // 30 s of 0.5 s buckets
const DEFAULT_PARAMS: SimulationParams = {
  layers: 2,
  maxAttempts: 3,
  retryAt: "every",
  backoff: false,
  budget: false,
  usersPerSecond: 50,
  capacityPerSecond: CAPACITY,
};

const seconds = (ms: number) => (ms / 1000).toFixed(1);

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Positions for one diagram size and chain length. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly nodes: readonly Box[];
  readonly lanes: readonly (readonly Point[])[];
  readonly hopRate: readonly Point[];
  readonly hopFactor: readonly Point[];
  readonly hopAnchor: "start" | "middle";
  readonly rateSize: number;
  readonly nodeFont: number;
  readonly glyphScale: number;
  readonly packetR: number;
  readonly weightPer: number;
  readonly caption: number;
  readonly success: { at: Point; size: number };
  readonly usersRate: { at: Point; anchor: "start" | "middle" };
  readonly waiting: { at: Point; size: number };
  readonly factor: { at: Point; size: number };
  readonly capacity: Point;
  readonly queue: Box & { label: Point };
  readonly load: { at: Point; size: number };
  /** Retry mark and maxAttempts label per node (labels only on the wide layout). */
  readonly retry: (index: number) => { mark: Point; label?: Point };
  readonly tokens: (index: number) => { cells: Box; label: Point; anchor: "start" | "middle" };
}

/** Horizontal chain: users at the left, the backend at the right. */
function wideLayout(count: number): Layout {
  const width = 1000;
  const margin = 90;
  const y = 200;
  const w = count <= 4 ? 132 : count === 5 ? 112 : 96;
  const h = 92;
  const xs = Array.from(
    { length: count },
    (_, index) => margin + ((width - 2 * margin) / (count - 1)) * index,
  );
  const nodes = xs.map((x) => ({ x, y, w, h }));
  const lanes = xs.slice(0, -1).map((x, index): Point[] => [
    [x + w / 2 + 4, y],
    [(xs[index + 1] ?? x) - w / 2 - 6, y],
  ]);
  const mids = lanes.map((lane) => ((lane[0]?.[0] ?? 0) + (lane[1]?.[0] ?? 0)) / 2);
  const first = xs[0] ?? 0;
  const last = xs.at(-1) ?? 0;
  const below = y + h / 2;
  return {
    width,
    height: 380,
    nodes,
    lanes,
    hopRate: mids.map((x): Point => [x, y - 26]),
    hopFactor: mids.map((x): Point => [x, y + 28]),
    hopAnchor: "middle",
    rateSize: count >= 5 ? 20 : 24,
    nodeFont: 14,
    glyphScale: 1.15,
    packetR: 5,
    weightPer: 60,
    caption: 13,
    success: { at: [first, 70], size: 40 },
    usersRate: { at: [first, y - h / 2 - 14], anchor: "middle" },
    waiting: { at: [first, below + 62], size: 22 },
    factor: { at: [last, 70], size: 40 },
    capacity: [last, y - h / 2 - 14],
    queue: { x: last - 60, y: below + 14, w: 120, h: 12, label: [last, below + 42] },
    load: { at: [last, below + 108], size: 26 },
    retry: (index) => ({
      mark: [(xs[index] ?? 0) + w / 2 - 16, y - h / 2 + 15],
      label: [xs[index] ?? 0, y - h / 2 - 14],
    }),
    tokens: (index) => ({
      cells: { x: (xs[index] ?? 0) - 40, y: below + 14, w: 80, h: 8 },
      label: [xs[index] ?? 0, below + 38],
      anchor: "middle",
    }),
  };
}

/** Vertical chain for narrow stages: users on top, the backend at the bottom, numbers right. */
function narrowLayout(count: number): Layout {
  const width = 400;
  const x = 120;
  const w = 130;
  const h = 56;
  const ys = Array.from({ length: count }, (_, index) => 56 + index * 92);
  const nodes = ys.map((y) => ({ x, y, w, h }));
  const lanes = ys.slice(0, -1).map((y, index): Point[] => [
    [x, y + h / 2 + 3],
    [x, (ys[index + 1] ?? y) - h / 2 - 4],
  ]);
  const mids = ys.slice(0, -1).map((y, index) => (y + (ys[index + 1] ?? y)) / 2);
  const top = ys[0] ?? 0;
  const bottom = ys.at(-1) ?? 0;
  return {
    width,
    height: bottom + 96,
    nodes,
    lanes,
    hopRate: mids.map((y): Point => [x + 18, y - 1]),
    hopFactor: mids.map((y): Point => [x + 98, y - 1]),
    hopAnchor: "start",
    rateSize: 18,
    nodeFont: 13,
    glyphScale: 0.8,
    packetR: 4,
    weightPer: 90,
    caption: 12,
    success: { at: [330, top + 4], size: 26 },
    usersRate: { at: [8, top], anchor: "start" },
    waiting: { at: [330, top + 50], size: 16 },
    factor: { at: [330, bottom + 4], size: 26 },
    capacity: [x, bottom + h / 2 + 13],
    queue: { x: x - 60, y: bottom + h / 2 + 26, w: 120, h: 10, label: [x, bottom + h / 2 + 50] },
    load: { at: [330, bottom + 66], size: 18 },
    retry: (index) => ({ mark: [x + w / 2 - 13, (ys[index] ?? 0) - h / 2 + 12] }),
    tokens: (index) => ({
      cells: { x: 6, y: (ys[index] ?? 0) - 6, w: 42, h: 7 },
      label: [6, (ys[index] ?? 0) + 12],
      anchor: "start",
    }),
  };
}

export function RetryStormDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState(DEFAULT_PARAMS);
  const [incidentPercent, setIncidentPercent] = useState(0);
  // The model is mutable; `frame` re-renders after each change to it.
  const [sim, setSim] = useState(() => new RetryStormSimulation(DEFAULT_PARAMS));
  const [, setFrame] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const now = phase(sim);
  const status: StageStatus | null =
    now.kind === "incident"
      ? { text: copy.status.incident(seconds(now.leftMs)), tone: "fail" }
      : now.kind === "watching"
        ? { text: copy.status.watching, tone: "block" }
        : now.kind === "stuck"
          ? { text: copy.status.stuck(seconds(now.sinceMs)), tone: "fail" }
          : now.kind === "recovered"
            ? { text: copy.status.recovered(seconds(now.afterMs)), tone: "ok" }
            : null;

  // The model moves in whole 100 ms ticks; frames are shorter, so carry the remainder.
  const carry = useRef(0);
  useStageClock(
    (ms) => {
      carry.current += ms;
      const whole = Math.floor(carry.current / TICK_MS) * TICK_MS;
      carry.current -= whole;
      if (whole > 0) sim.advance(whole);
      setFrame((frame) => frame + 1);
    },
    sim.now,
    status,
  );

  /** Layers, attempts and where to retry shape the chain, so they restart the run. */
  const restart = (change: Partial<SimulationParams>) => {
    const next = { ...params, ...change };
    setParams(next);
    setSim(new RetryStormSimulation(next));
  };
  /** Load, backoff and the budget change during the run, as an operator could. */
  const updateLive = (
    change: Partial<Pick<SimulationParams, "usersPerSecond" | "backoff" | "budget">>,
  ) => {
    setParams((current) => ({ ...current, ...change }));
    sim.update(change);
    setFrame((frame) => frame + 1);
  };

  const count = sim.params.layers + 2;
  const L = narrow ? narrowLayout(count) : wideLayout(count);
  const rates = hopRates(sim);
  const users = rates[0] ?? 0;
  const capacityNow = sim.params.capacityPerSecond * sim.capacityFactorAt(sim.now);
  const end = Math.floor(sim.now / BUCKET_MS) * BUCKET_MS;
  const lastSecond = sim.totals(end - 1000, end);
  const overloaded = lastSecond.offered > lastSecond.capacity + 1e-9;
  const factor = sim.amplification();
  const successRate = sim.userSuccessRate();
  const queueTones = queueCells(sim.queueLength);
  const queueTone = queueTones[0] ?? "idle";

  const buckets = recentBuckets(sim, CHART_BUCKETS);
  const offered = buckets.map((bucket) => (bucket ? perSecond(bucket.offered) : 0));
  const served = buckets.map((bucket) => (bucket ? perSecond(bucket.served) : 0));
  const capacity = buckets.map((bucket) => (bucket ? perSecond(bucket.capacity) : CAPACITY));
  const top = chartMax(offered, CAPACITY);

  const label = (index: number) =>
    index === 0 ? copy.users : index === count - 1 ? copy.backend : copy.service(index);
  const glyph = (index: number) =>
    index === 0 ? "users" : index === count - 1 ? "database" : "service";

  return (
    <section aria-label={copy.title} className="grid w-full gap-5 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1100px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Hops: thicker and amber as attempts multiply */}
          {L.lanes.map((points, hop) => {
            const rate = rates[hop] ?? 0;
            const tone = hopTone(rate, users);
            return (
              <g key={hop}>
                <Lane
                  points={points}
                  tone={tone}
                  weight={loadWeight(rate, L.weightPer, 1.6, narrow ? 5 : 7)}
                />
                {hopDots(rate, sim.now).map((t, dot) => (
                  <Packet
                    key={dot}
                    points={points}
                    t={t}
                    tone={tone === "block" ? "block" : "on"}
                    r={L.packetR}
                  />
                ))}
                <Label
                  x={L.hopRate[hop]?.[0] ?? 0}
                  y={L.hopRate[hop]?.[1] ?? 0}
                  anchor={L.hopAnchor}
                  size={L.rateSize}
                  weight={650}
                  tone={rate === 0 ? "idle" : tone}
                  mono
                >
                  {rate}/s
                </Label>
                {users > 0 ? (
                  <Label
                    x={L.hopFactor[hop]?.[0] ?? 0}
                    y={L.hopFactor[hop]?.[1] ?? 0}
                    anchor={L.hopAnchor}
                    size={L.caption}
                    weight={500}
                    tone={tone === "block" ? "block" : "idle"}
                    mono
                  >
                    ×{(rate / users).toFixed(1)}
                  </Label>
                ) : null}
              </g>
            );
          })}

          {/* Nodes, retry marks and token buckets */}
          {L.nodes.map((box, index) => {
            const layer = index;
            const isLayer = index > 0 && index < count - 1;
            const retrying = isLayer && sim.retries(layer);
            const throttle = isLayer ? sim.throttles[layer - 1] : null;
            const isBackend = index === count - 1;
            const tone: Tone | undefined =
              isBackend && (capacityNow < CAPACITY || overloaded) ? "fail" : undefined;
            const retry = L.retry(index);
            const tokens = L.tokens(index);
            const spent = throttle ? throttle.tokens <= BUDGET.maxTokens / 2 : false;
            return (
              <g key={index}>
                <Node
                  {...box}
                  role={index === 0 ? "client" : isBackend ? "store" : "service"}
                  glyph={glyph(index)}
                  label={label(index)}
                  tone={tone}
                  fontSize={L.nodeFont}
                  glyphScale={L.glyphScale}
                />
                {retrying ? (
                  <>
                    <LoopMark
                      x={retry.mark[0]}
                      y={retry.mark[1]}
                      size={narrow ? 11 : 14}
                      tone={(rates[layer] ?? 0) > users * 1.05 ? "block" : "on"}
                    />
                    {retry.label ? (
                      <Label x={retry.label[0]} y={retry.label[1]} size={12} weight={500} mono>
                        maxAttempts {sim.params.maxAttempts}
                      </Label>
                    ) : null}
                  </>
                ) : null}
                {throttle ? (
                  <>
                    <Cells
                      {...tokens.cells}
                      slots={BUDGET.maxTokens}
                      gap={narrow ? 1 : 2}
                      tones={Array.from({ length: Math.floor(throttle.tokens) }, () =>
                        spent ? "block" : "on",
                      )}
                    />
                    <Label
                      x={tokens.label[0]}
                      y={tokens.label[1]}
                      anchor={tokens.anchor}
                      size={narrow ? 10 : 11}
                      tone={spent ? "block" : "idle"}
                      mono
                    >
                      {spent
                        ? copy.tokensSpent(throttle.tokens.toFixed(1))
                        : copy.tokens(throttle.tokens.toFixed(1))}
                    </Label>
                  </>
                ) : null}
              </g>
            );
          })}

          {/* Users: success above, waiting below */}
          <ValueLabel
            x={L.success.at[0]}
            y={L.success.at[1]}
            size={L.success.size}
            captionSize={L.caption}
            caption={copy.userSuccess}
            value={successRate === -1 ? "-" : `${Math.round(successRate * 100)}%`}
            tone={successRate === -1 ? "idle" : successRate < 0.99 ? "fail" : "on"}
          />
          <Label
            x={L.usersRate.at[0]}
            y={L.usersRate.at[1]}
            anchor={L.usersRate.anchor}
            size={L.caption}
            weight={500}
            mono
          >
            {sim.params.usersPerSecond}/s
          </Label>
          <ValueLabel
            x={L.waiting.at[0]}
            y={L.waiting.at[1]}
            size={L.waiting.size}
            captionSize={L.caption - 1}
            caption={copy.waiting}
            value={sim.usersWaiting}
            tone={sim.usersWaiting > sim.params.usersPerSecond ? "block" : "on"}
          />

          {/* Backend: load factor above, queue and load below */}
          <ValueLabel
            x={L.factor.at[0]}
            y={L.factor.at[1]}
            size={L.factor.size}
            captionSize={L.caption}
            caption={copy.loadFactor}
            value={`×${factor.toFixed(1)}`}
            tone={factor > 1.2 ? "block" : "on"}
          />
          <Label
            x={L.capacity[0]}
            y={L.capacity[1]}
            size={L.caption}
            weight={500}
            tone={capacityNow < CAPACITY ? "fail" : "idle"}
            mono
          >
            {copy.capacity(Math.round(capacityNow))}
          </Label>
          <Cells {...L.queue} slots={10} gap={1.5} tones={queueTones} />
          <Label
            x={L.queue.label[0]}
            y={L.queue.label[1]}
            size={L.caption - 1}
            weight={500}
            tone={queueTone === "on" ? "idle" : queueTone}
            mono
          >
            {copy.queue(sim.queueLength, QUEUE_LIMIT)}
          </Label>
          <ValueLabel
            x={L.load.at[0]}
            y={L.load.at[1]}
            size={L.load.size}
            captionSize={L.caption - 1}
            caption={copy.offeredVsCapacity}
            value={`${lastSecond.offered}/${Math.round(lastSecond.capacity)}`}
            tone={overloaded ? "fail" : "on"}
          />
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-1.5">
          <StripAxis top={`${top}/s`} height={60} />
          <div className="grid gap-1">
            <LineStrip
              title={copy.chartTitle}
              max={top}
              height={60}
              shade={buckets.map((bucket) =>
                bucket && bucket.capacity < (CAPACITY * BUCKET_MS) / 1000 - 1e-6
                  ? "fail"
                  : undefined,
              )}
              series={[
                { values: capacity, tone: "idle", weight: 1.2, dashed: true },
                { values: served, tone: "on", weight: 1.6 },
                { values: offered, tone: "block", weight: 2.4 },
              ]}
            />
            <BandRow cells={buckets.map(userFailureCell)} height={6} gap={1} />
          </div>
          <span />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Legend
              items={[
                { label: copy.legendOffered, tone: "block", shape: "line" },
                { label: copy.legendServed, tone: "on", shape: "line" },
                { label: copy.legendCapacity, tone: "idle", shape: "dashed" },
                { label: copy.legendUserFailed, tone: "fail" },
              ]}
            />
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
              {copy.modelSpec}
              <InfoTip text={copy.modelTip} />
            </span>
          </div>
        </div>

        <div className="mt-5 border-t border-slate-300/70 pt-4">
          <ControlColumns template="repeat(4, minmax(0, 1fr))">
            <ControlColumn title={copy.incidentTitle}>
              <ChoiceControl
                label={copy.incidentCapacity}
                value={incidentPercent}
                options={[0, 25, 50, 75].map((value) => ({ value, label: `${value}%` }))}
                onChange={setIncidentPercent}
              />
              <div>
                <ActionButton
                  tone="fail"
                  disabled={now.kind === "incident"}
                  onClick={() => {
                    sim.startIncident(INCIDENT_MS, incidentPercent / 100);
                    setFrame((frame) => frame + 1);
                  }}
                >
                  {copy.startIncident(INCIDENT_MS / 1000)}
                </ActionButton>
              </div>
            </ControlColumn>
            <ControlColumn title={copy.loadTitle}>
              <RangeControl
                label={copy.usersPerSecond}
                value={params.usersPerSecond}
                min={10}
                max={90}
                step={10}
                format={(value) => `${value}/s`}
                onChange={(value) => updateLive({ usersPerSecond: value })}
              />
            </ControlColumn>
            <ControlColumn title={copy.structureTitle} restarts>
              <div className="grid grid-cols-2 gap-x-5 gap-y-3">
                <RangeControl
                  label={copy.layers}
                  value={params.layers}
                  min={1}
                  max={4}
                  onChange={(value) => restart({ layers: value })}
                />
                <RangeControl
                  label={copy.maxAttempts}
                  param="maxAttempts"
                  value={params.maxAttempts}
                  min={1}
                  max={5}
                  onChange={(value) => restart({ maxAttempts: value })}
                />
              </div>
              <ChoiceControl<RetryAt>
                label={copy.retryAt}
                value={params.retryAt}
                options={[
                  { value: "every", label: copy.retryEvery },
                  { value: "last", label: copy.retryLast },
                ]}
                onChange={(value) => restart({ retryAt: value })}
              />
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-500">
                {copy.perRequestMax(sim.maxAmplification())}
                <InfoTip text={copy.perRequestTip} />
              </span>
            </ControlColumn>
            <ControlColumn title={copy.mitigationTitle}>
              <SwitchControl
                label={copy.backoff}
                spec={`initialBackoff ${BACKOFF.initialBackoffMs / 1000}s  maxBackoff ${BACKOFF.maxBackoffMs / 1000}s  ×${BACKOFF.backoffMultiplier}`}
                checked={params.backoff}
                onChange={(checked) => updateLive({ backoff: checked })}
              />
              <SwitchControl
                label={copy.budget}
                spec={`retryThrottling maxTokens ${BUDGET.maxTokens}  tokenRatio ${BUDGET.tokenRatio}`}
                checked={params.budget}
                onChange={(checked) => updateLive({ budget: checked })}
              />
            </ControlColumn>
          </ControlColumns>
        </div>
      </div>
    </section>
  );
}
