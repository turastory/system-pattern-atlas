import { useMemo, useRef, useState } from "react";

import { COPY } from "@/entities/pattern/catalog/jitter/copy";
import {
  CONFIG_NAMES,
  THUMBNAIL_SCENARIO,
  type JitterKind,
  type SimulationParams,
} from "@/entities/pattern/catalog/jitter/simulation";
import {
  axisFor,
  formatMs,
  lanePackets,
  packetRadius,
  peakBin,
  rejecting,
  retryBins,
  runState,
  stepTones,
  traceRun,
  type Axis,
  type RunTrace,
  type StepTones,
} from "@/entities/pattern/catalog/jitter/stage";
import { useLocale } from "@/shared/i18n/locale";
import { TimeBins } from "@/shared/sim/bins";
import { Legend } from "@/shared/sim/charts";
import { Diagram, Label, Lane, Node, Packet, StepBadge, ValueLabel } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import {
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  InfoTip,
  RangeControl,
} from "@/shared/sim/panel";
import { FAINT, INK } from "@/shared/sim/palette";
import { TimeAxis, timeX, type TimeScale } from "@/shared/sim/timeline";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

type Variant = Exclude<JitterKind, "none">;
const VARIANTS = ["full", "equal", "decorrelated", "randomized"] as const;
const WAITS = [50, 100, 300] as const;
const MAX_WAITS = [300, 1000, 2000] as const;
const CLIENTS = [50, 100, 200] as const;
const CAPACITIES = [250, 500, 1000] as const;

interface Settings {
  readonly variant: Variant;
  readonly base: Omit<SimulationParams, "kind">;
}

/** application.yml against the thumbnail's burst: 100 clients, 500 per second, full jitter. */
const DEFAULT_SETTINGS: Settings = { variant: "full", base: THUMBNAIL_SCENARIO.params };

type Step = keyof StepTones;
const STEPS: readonly Step[] = ["burst", "reject", "wait", "retry"];

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Positions for one diagram size; `row(top)` places a run's row from its top edge. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly rowTops: readonly [number, number];
  readonly maxBins: number;
  readonly title: { readonly x: number; readonly dy: number; readonly size: number };
  readonly binsTitle: { readonly x: number; readonly dy: number; readonly size: number };
  readonly value: {
    readonly x: number;
    readonly dy: number;
    readonly size: number;
    readonly caption: number;
    readonly anchor: "middle" | "end";
  };
  readonly client: Box;
  readonly server: Box;
  readonly out: readonly Point[];
  readonly back: readonly Point[];
  readonly badges: Record<Step, { readonly at: Point; readonly labelAt: "above" | "below" }>;
  readonly badgeR: number;
  readonly nodeFont: number;
  readonly glyphScale: number;
  readonly packetR: readonly [number, number];
  readonly left: { readonly dy: number; readonly size: number };
  readonly scale: Omit<TimeScale, "maxMs">;
  readonly base: number;
  readonly barH: number;
  readonly doneSize: number;
  readonly axisDy: number;
  readonly axisSize: number;
}

const shift = (points: readonly Point[], dy: number): Point[] =>
  points.map(([x, y]) => [x, y + dy] as Point);

const WIDE: Layout = {
  width: 1000,
  height: 374,
  rowTops: [24, 196],
  maxBins: 80,
  title: { x: 24, dy: 6, size: 14 },
  binsTitle: { x: 390, dy: 6, size: 12 },
  value: { x: 300, dy: 52, size: 28, caption: 12, anchor: "middle" },
  client: { x: 72, y: 104, w: 112, h: 60 },
  server: { x: 300, y: 104, w: 112, h: 60 },
  out: [
    [132, 92],
    [240, 92],
  ],
  back: [
    [240, 116],
    [132, 116],
  ],
  badges: {
    burst: { at: [160, 92], labelAt: "above" },
    retry: { at: [212, 92], labelAt: "above" },
    reject: { at: [212, 116], labelAt: "below" },
    wait: { at: [160, 116], labelAt: "below" },
  },
  badgeR: 10,
  nodeFont: 13,
  glyphScale: 1,
  packetR: [3, 13],
  left: { dy: 150, size: 12 },
  scale: { x: 390, w: 590 },
  base: 150,
  barH: 112,
  doneSize: 12,
  axisDy: 2,
  axisSize: 11,
};

const NARROW: Layout = {
  width: 400,
  height: 492,
  rowTops: [8, 246],
  maxBins: 44,
  title: { x: 8, dy: 10, size: 13 },
  binsTitle: { x: 14, dy: 124, size: 10.5 },
  value: { x: 392, dy: 32, size: 22, caption: 10.5, anchor: "end" },
  client: { x: 48, y: 76, w: 84, h: 48 },
  server: { x: 352, y: 76, w: 84, h: 48 },
  out: [
    [92, 66],
    [308, 66],
  ],
  back: [
    [308, 86],
    [92, 86],
  ],
  badges: {
    burst: { at: [150, 66], labelAt: "above" },
    retry: { at: [250, 66], labelAt: "above" },
    reject: { at: [250, 86], labelAt: "below" },
    wait: { at: [150, 86], labelAt: "below" },
  },
  badgeR: 9,
  nodeFont: 11.5,
  glyphScale: 0.8,
  packetR: [2.5, 10],
  left: { dy: 108, size: 10.5 },
  scale: { x: 14, w: 366 },
  base: 222,
  barH: 76,
  doneSize: 10.5,
  axisDy: 2,
  axisSize: 10,
};

interface Run {
  readonly none: RunTrace;
  readonly variant: RunTrace;
  readonly wide: { readonly axis: Axis; readonly peak: number };
  readonly narrow: { readonly axis: Axis; readonly peak: number };
}

/** Both runs are deterministic from 0 ms, so they are traced to the end once and replayed. */
function newRun({ variant, base }: Settings): Run {
  const none = traceRun({ ...base, kind: "none" });
  const other = traceRun({ ...base, kind: variant });
  const fit = (layout: Layout) => {
    const axis = axisFor([none, other], layout.maxBins);
    return { axis, peak: peakBin([none, other], axis.binMs, axis.maxMs) };
  };
  return { none, variant: other, wide: fit(WIDE), narrow: fit(NARROW) };
}

export function JitterDemo() {
  const copy = COPY[useLocale()];
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const run = useMemo(() => newRun(settings), [settings]);
  const [now, setNow] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const traces = [run.none, run.variant] as const;
  const states = traces.map((trace) => runState(trace, now));
  const finished = states.every((state) => state.done);
  const status: StageStatus | null = finished ? { text: copy.status.done, tone: "ok" } : null;

  // Playback of traced runs: any frame length works, no fixed-step remainder to carry.
  useStageClock((ms) => setNow((current) => current + ms), now, status);

  const restart = (change: Partial<Settings>, baseChange?: Partial<Settings["base"]>) => {
    setSettings((current) => ({
      ...current,
      ...change,
      base: { ...current.base, ...baseChange, policy: { ...current.base.policy } },
    }));
    setNow(0);
  };
  const restartPolicy = (change: Partial<Settings["base"]["policy"]>) => {
    setSettings((current) => ({
      ...current,
      base: { ...current.base, policy: { ...current.base.policy, ...change } },
    }));
    setNow(0);
  };

  const L = narrow ? NARROW : WIDE;
  const { axis, peak } = narrow ? run.narrow : run.wide;
  const scale: TimeScale = { ...L.scale, maxMs: axis.maxMs };
  const { clients, capacityPerSecond, policy } = settings.base;
  const kindName = (trace: RunTrace) =>
    trace.kind === "randomized"
      ? `${copy.kindName.randomized} ±${Math.round(policy.randomizedWaitFactor * 100)}%`
      : copy.kindName[trace.kind];

  const lastTop = L.rowTops[1];
  const cursorX = timeX(scale, now);

  return (
    <section aria-label={copy.title} className="grid w-full gap-3 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[960px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {traces.map((trace, row) => {
            const top = L.rowTops[row] ?? 0;
            const state = states[row] ?? { attempts: 0, remaining: clients, done: false };
            const tones = stepTones(trace, now, state);
            const out = shift(L.out, top);
            const back = shift(L.back, top);
            const base = top + L.base;
            const doneAt = trace.completedAt;
            const doneX = doneAt === null ? null : timeX(scale, doneAt);
            const doneAnchor =
              doneX !== null && doneX > L.scale.x + L.scale.w - 70 ? "end" : "middle";
            return (
              <g key={trace.kind}>
                {/* Lanes */}
                <Lane
                  points={out}
                  tone={tones.retry !== "idle" ? "probe" : tones.burst}
                  weight={1.6}
                />
                <Lane points={back} tone={tones.reject} weight={1.6} />

                {/* Nodes */}
                <Node
                  {...L.client}
                  y={L.client.y + top}
                  role="client"
                  glyph="users"
                  label={copy.clients(clients)}
                  fontSize={L.nodeFont}
                  glyphScale={L.glyphScale}
                />
                <Node
                  {...L.server}
                  y={L.server.y + top}
                  role="service"
                  glyph="service"
                  label={copy.server(capacityPerSecond)}
                  tone={rejecting(trace, now) ? "fail" : undefined}
                  fontSize={L.nodeFont}
                  glyphScale={L.glyphScale}
                />

                {/* Packets: one per 10 ms tick, sized by how many attempts it carries */}
                {lanePackets(trace, now).map((packet) => (
                  <Packet
                    key={packet.key}
                    points={packet.lane === "out" ? out : back}
                    t={packet.t}
                    tone={packet.tone}
                    r={packetRadius(packet.count, ...L.packetR)}
                    {...(packet.mark ? { mark: packet.mark } : {})}
                  />
                ))}

                {/* Step badges over the packets; names on the first row only */}
                {STEPS.map((step, index) => (
                  <StepBadge
                    key={step}
                    x={L.badges[step].at[0]}
                    y={L.badges[step].at[1] + top}
                    n={index + 1}
                    r={L.badgeR}
                    tone={tones[step]}
                    labelAt={L.badges[step].labelAt}
                    {...(row === 0 ? { label: copy.steps[step] } : {})}
                  />
                ))}

                <Label
                  x={L.title.x}
                  y={top + L.title.dy}
                  anchor="start"
                  size={L.title.size}
                  weight={650}
                  tone="on"
                >
                  {kindName(trace)}
                </Label>
                <ValueLabel
                  x={L.value.x}
                  y={top + L.value.dy}
                  size={L.value.size}
                  captionSize={L.value.caption}
                  anchor={L.value.anchor}
                  caption={copy.received}
                  value={String(state.attempts)}
                  tone={state.attempts === 0 ? "idle" : "on"}
                />
                <Label
                  x={L.client.x}
                  y={top + L.left.dy}
                  size={L.left.size}
                  tone={state.remaining > 0 && state.attempts > 0 ? "probe" : "idle"}
                  mono
                >
                  {copy.left(state.remaining)}
                </Label>

                {/* The hero: retries reaching the server over time, shared scales */}
                {row === 0 ? (
                  <Label
                    x={L.binsTitle.x}
                    y={top + L.binsTitle.dy}
                    anchor="start"
                    size={L.binsTitle.size}
                  >
                    {copy.binsTitle(formatMs(axis.binMs))}
                  </Label>
                ) : null}
                <TimeBins
                  scale={scale}
                  binMs={axis.binMs}
                  bins={retryBins(trace, now, axis.binMs, axis.maxMs)}
                  y={base}
                  h={L.barH}
                  max={peak}
                />
                {state.done && doneX !== null && doneAt !== null ? (
                  <g data-done={trace.kind}>
                    <path
                      d={`M${doneX} ${base - L.barH - 4}V${base}`}
                      stroke={INK}
                      strokeWidth={1.4}
                      strokeDasharray="5 3"
                    />
                    <Label
                      x={doneX + (doneAnchor === "end" ? 4 : 0)}
                      y={base - L.barH - 4 - L.doneSize * 0.8}
                      anchor={doneAnchor}
                      size={L.doneSize}
                      weight={600}
                      tone="on"
                      mono
                    >
                      {copy.allDone(formatMs(doneAt))}
                    </Label>
                  </g>
                ) : null}
              </g>
            );
          })}

          {/* Where the replay is now: across both rows when the charts sit side by side with the
              diagrams, over each chart when they stack under them */}
          {!finished ? (
            <path
              d={
                L === WIDE
                  ? `M${cursorX} ${L.rowTops[0] + L.base - L.barH}V${lastTop + L.base}`
                  : L.rowTops
                      .map((top) => `M${cursorX} ${top + L.base - L.barH}V${top + L.base}`)
                      .join("")
              }
              stroke={FAINT}
              strokeWidth={1}
            />
          ) : null}
          <TimeAxis
            scale={scale}
            y={lastTop + L.base + L.axisDy}
            ticks={axis.ticks}
            format={formatMs}
            size={L.axisSize}
          />
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Legend
            items={[
              { label: copy.legendAccepted, tone: "probe" },
              { label: copy.legendRejected, tone: "fail" },
              { label: copy.legendDone, tone: "on", shape: "dashed" },
            ]}
          />
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
            {copy.modelSpec}
            <InfoTip text={copy.modelTip} />
          </span>
        </div>

        <div className="mt-4 border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0, 26fr) minmax(0, 48fr) minmax(0, 26fr)">
            <ControlColumn title={copy.variantTitle} restarts>
              <ChoiceControl<Variant>
                label={copy.kind}
                tip={copy.kindTip}
                value={settings.variant}
                options={VARIANTS.map((value) => ({ value, label: copy.kindOptions[value] }))}
                onChange={(value) => restart({ variant: value })}
              />
            </ControlColumn>
            <ControlColumn title={copy.policyTitle} restarts>
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                <ChoiceControl<number>
                  label={copy.waitDuration}
                  param={CONFIG_NAMES.waitDurationMs}
                  tip={copy.waitDurationTip}
                  value={policy.waitDurationMs}
                  options={WAITS.map((value) => ({ value, label: formatMs(value) }))}
                  onChange={(value) => restartPolicy({ waitDurationMs: value })}
                />
                <ChoiceControl<number>
                  label={copy.maxWait}
                  param={CONFIG_NAMES.exponentialMaxWaitDurationMs}
                  tip={copy.maxWaitTip}
                  value={policy.exponentialMaxWaitDurationMs}
                  options={MAX_WAITS.map((value) => ({ value, label: formatMs(value) }))}
                  onChange={(value) => restartPolicy({ exponentialMaxWaitDurationMs: value })}
                />
                <RangeControl
                  label={copy.factor}
                  param={CONFIG_NAMES.randomizedWaitFactor}
                  tip={copy.factorTip}
                  value={policy.randomizedWaitFactor}
                  min={0.1}
                  max={0.9}
                  step={0.1}
                  format={(value) => value.toFixed(1)}
                  onChange={(value) => restartPolicy({ randomizedWaitFactor: value })}
                />
              </div>
            </ControlColumn>
            <ControlColumn title={copy.contentionTitle} tip={copy.contentionTip} restarts>
              <ChoiceControl<number>
                label={copy.clientsLabel}
                value={clients}
                options={CLIENTS.map((value) => ({ value, label: String(value) }))}
                onChange={(value) => restart({}, { clients: value })}
              />
              <ChoiceControl<number>
                label={copy.capacityLabel}
                value={capacityPerSecond}
                options={CAPACITIES.map((value) => ({ value, label: copy.perSecond(value) }))}
                onChange={(value) => restart({}, { capacityPerSecond: value })}
              />
            </ControlColumn>
          </ControlColumns>
        </div>
      </div>
    </section>
  );
}
