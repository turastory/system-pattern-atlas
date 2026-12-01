import { useRef, useState } from "react";

import { COPY } from "@/entities/pattern/catalog/rate-limiting/copy";
import {
  ALGORITHMS,
  CONFIG_NAMES,
  rateAt,
  RateLimitingSimulation,
  THUMBNAIL_SCENARIO,
  TICK_MS,
  type Algorithm,
  type SimulationParams,
} from "@/entities/pattern/catalog/rate-limiting/simulation";
import {
  boundaryAges,
  decisions,
  flowDots,
  gateTone,
  limiterLevel,
  recentCounts,
  SPAN_MS,
  TrafficPlan,
} from "@/entities/pattern/catalog/rate-limiting/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Legend } from "@/shared/sim/charts";
import { Diagram, Label, Lane, Node, Packet, StepBadge, ValueLabel } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LevelCells } from "@/shared/sim/level";
import {
  ActionButton,
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  InfoTip,
  RangeControl,
} from "@/shared/sim/panel";
import { MUTED, WIRE, type Tone } from "@/shared/sim/palette";
import { TimeBand } from "@/shared/sim/steps";
import { timeX, type TimeScale } from "@/shared/sim/timeline";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** The thumbnail scenario's limits: 10 requests/s for every limiter (envoy.yaml's descriptor). */
const DEFAULT_LIMITS = {
  tokenBucket: THUMBNAIL_SCENARIO.base.tokenBucket,
  window: THUMBNAIL_SCENARIO.base.window,
} as const;
type Limits = Pick<SimulationParams, "tokenBucket" | "window">;

/** How long a request takes to cross the lane into a limiter (drawing only). */
const HOP_MS = 300;
const FILL_INTERVALS = [100, 500, 1000, 2000] as const;

interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly rows: Record<Algorithm, number>;
  readonly title: { readonly x: number; readonly dy: number; readonly size: number };
  readonly entry: (algorithm: Algorithm) => Point[];
  readonly gate: { readonly x: number; readonly w: number; readonly h: number };
  /** Decision history: age 0 at `x`, SPAN_MS at `x + w`. */
  readonly history: TimeScale;
  readonly passY: number;
  readonly rejectY: number;
  readonly passed: { readonly x: number; readonly dy: number; readonly size: number };
  readonly rejected: { readonly x: number; readonly dy: number; readonly size: number };
  readonly small: number;
  readonly caption: number;
  readonly badgeR: number;
  readonly packetR: number;
}

const WIDE_ROWS: Record<Algorithm, number> = {
  "token-bucket": 80,
  "fixed-window": 196,
  "sliding-window": 312,
};

const WIDE: Layout = {
  width: 1000,
  height: 360,
  wide: true,
  rows: WIDE_ROWS,
  title: { x: 170, dy: -46, size: 13 },
  entry: (algorithm) => {
    const offset = { "token-bucket": -14, "fixed-window": 0, "sliding-window": 14 }[algorithm];
    return [
      [98, WIDE_ROWS["fixed-window"] + offset],
      [140, WIDE_ROWS[algorithm]],
    ];
  },
  gate: { x: 270, w: 200, h: 60 },
  history: { x: 402, w: 388, maxMs: SPAN_MS },
  passY: -6,
  rejectY: 15,
  passed: { x: 812, dy: 0, size: 28 },
  rejected: { x: 924, dy: 0, size: 22 },
  small: 11.5,
  caption: 12,
  badgeR: 9,
  packetR: 3.6,
};

const NARROW_ROWS: Record<Algorithm, number> = {
  "token-bucket": 86,
  "fixed-window": 200,
  "sliding-window": 314,
};

const NARROW: Layout = {
  width: 400,
  height: 356,
  wide: false,
  rows: NARROW_ROWS,
  title: { x: 0, dy: -46, size: 12 },
  entry: (algorithm) => [
    [0, NARROW_ROWS[algorithm]],
    [4, NARROW_ROWS[algorithm]],
  ],
  gate: { x: 76, w: 136, h: 56 },
  history: { x: 170, w: 138, maxMs: SPAN_MS },
  passY: -5,
  rejectY: 13,
  passed: { x: 318, dy: -6, size: 20 },
  rejected: { x: 318, dy: 30, size: 13 },
  small: 10,
  caption: 9.5,
  badgeR: 7,
  packetR: 2.6,
};

function newRun(limits: Limits, base: number, burstRps: number) {
  const plan = new TrafficPlan(base, burstRps);
  return { plan, sim: new RateLimitingSimulation({ ...limits, schedule: plan.segments }) };
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
const interval = (ms: number) => (ms >= 1000 ? `${ms / 1000}s` : `${ms}ms`);

export function RateLimitingDemo() {
  const copy = COPY[useLocale()];
  const [limits, setLimits] = useState<Limits>(DEFAULT_LIMITS);
  // The model and the plan are mutable; `frame` re-renders after each change to them.
  const [run, setRun] = useState(() => newRun(DEFAULT_LIMITS, 2, 40));
  const [, setFrame] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const carry = useRef(0);
  const narrow = useStageWidth(diagramRef) < 640;
  const { plan, sim } = run;
  const now = sim.now;
  const episode = plan.current(now);

  const status: StageStatus | null = episode
    ? {
        text: copy.status[episode.kind](seconds(episode.toMs - now)),
        tone: "block",
      }
    : null;

  // The model steps in 10 ms ticks: carry the rest of short frames.
  useStageClock(
    (ms) => {
      carry.current += ms;
      const whole = Math.floor(carry.current / TICK_MS) * TICK_MS;
      carry.current -= whole;
      if (whole > 0) sim.advance(whole);
      setFrame((frame) => frame + 1);
    },
    now,
    status,
  );

  /** A new limit applies from the start: restart the run, keeping the client's rates. */
  const restart = (next: Limits) => {
    setLimits(next);
    setRun(newRun(next, plan.base, plan.burstRps));
    carry.current = 0;
  };
  const setBucket = (change: Partial<Limits["tokenBucket"]>) =>
    restart({ ...limits, tokenBucket: { ...limits.tokenBucket, ...change } });
  const touch = () => setFrame((frame) => frame + 1);

  const L = narrow ? NARROW : WIDE;
  const sending = rateAt(plan.segments, now);
  const bucket = limits.tokenBucket;
  const bucketRate = (bucket.tokensPerFill * 1000) / bucket.fillIntervalMs;
  const fillOptions = FILL_INTERVALS.map((ms) => ({ value: ms, label: interval(ms) }));

  return (
    <section aria-label={copy.title} className="grid w-full gap-3 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[960px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {L.wide ? (
            <>
              <Node
                x={56}
                y={WIDE_ROWS["fixed-window"]}
                w={84}
                h={64}
                role="client"
                glyph="client"
                label={copy.client}
                fontSize={13}
                glyphScale={0.95}
              />
              <ValueLabel
                x={56}
                y={WIDE_ROWS["fixed-window"] - 52}
                size={22}
                captionSize={L.caption}
                caption={copy.sending}
                value={copy.perSecond(sending)}
                tone="on"
              />
            </>
          ) : (
            <>
              <Label x={0} y={12} anchor="start" size={L.caption}>
                {copy.sending}
              </Label>
              <Label x={62} y={12} anchor="start" size={15} weight={650} tone="on" mono>
                {copy.perSecond(sending)}
              </Label>
            </>
          )}
          {ALGORITHMS.map((algorithm, index) => (
            <LimiterRow
              key={algorithm}
              algorithm={algorithm}
              sim={sim}
              layout={L}
              sending={sending}
              labelled={index === 0}
            />
          ))}
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <Legend
            items={[
              { label: copy.rejected, tone: "block", shape: "dot" },
              { label: copy.legendBoundary, tone: "idle", shape: "dashed" },
              { label: copy.legendPrevious, tone: "on" },
            ]}
          />
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
            {copy.modelSpec}
            <InfoTip text={copy.modelTip} />
          </span>
        </div>
        <div className="mt-3 border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0, 1fr) minmax(0, 1.4fr) minmax(0, 0.8fr)">
            <ControlColumn title={copy.clientTitle} className="max-sm:order-first">
              <RangeControl
                label={copy.base}
                tip={copy.baseTip}
                value={plan.base}
                min={0}
                max={30}
                step={1}
                format={copy.perSecond}
                onChange={(value) => {
                  plan.setBase(value);
                  touch();
                }}
              />
              <RangeControl
                label={copy.burstRate}
                tip={copy.burstRateTip}
                value={plan.burstRps}
                min={20}
                max={80}
                step={10}
                format={copy.perSecond}
                onChange={(value) => {
                  plan.setBurst(now, value);
                  touch();
                }}
              />
              <span className="inline-flex items-center gap-1.5">
                <ActionButton
                  tone="fail"
                  disabled={plan.busy(now)}
                  onClick={() => {
                    plan.burst(now, limits.window.windowMs);
                    touch();
                  }}
                >
                  {copy.burst}
                </ActionButton>
                <InfoTip text={copy.burstTip} />
              </span>
            </ControlColumn>
            <ControlColumn title={copy.bucketTitle} restarts tip={copy.bucketTip}>
              <div className="grid gap-x-6 gap-y-3 lg:grid-cols-2">
                <RangeControl
                  label={copy.maxTokens}
                  param={CONFIG_NAMES.maxTokens}
                  tip={copy.maxTokensTip}
                  value={bucket.maxTokens}
                  min={1}
                  max={30}
                  step={1}
                  onChange={(value) => setBucket({ maxTokens: value })}
                />
                <RangeControl
                  label={copy.tokensPerFill}
                  param={CONFIG_NAMES.tokensPerFill}
                  value={bucket.tokensPerFill}
                  min={1}
                  max={20}
                  step={1}
                  onChange={(value) => setBucket({ tokensPerFill: value })}
                />
                <ChoiceControl
                  label={copy.fillInterval}
                  param={CONFIG_NAMES.fillIntervalMs}
                  tip={copy.fillIntervalTip}
                  value={bucket.fillIntervalMs as (typeof FILL_INTERVALS)[number]}
                  options={fillOptions}
                  onChange={(value) => setBucket({ fillIntervalMs: value })}
                />
                <span className="self-end pb-1.5 font-mono text-[12px] text-slate-500">
                  {copy.rate(bucketRate)}
                </span>
              </div>
            </ControlColumn>
            <ControlColumn title={copy.windowTitle} restarts tip={copy.windowTip}>
              <RangeControl
                label={copy.limit}
                param="requests_per_unit"
                tip={copy.limitTip}
                value={limits.window.limit}
                min={1}
                max={30}
                step={1}
                onChange={(value) =>
                  restart({ ...limits, window: { ...limits.window, limit: value } })
                }
              />
              <span className="font-mono text-[11px] text-slate-400" translate="no">
                unit: second
              </span>
            </ControlColumn>
          </ControlColumns>
        </div>
      </div>
    </section>
  );
}

/** The config names and values a row's limiter runs with, in mono after its title. */
function spec(sim: RateLimitingSimulation, algorithm: Algorithm): string {
  const { tokenBucket, window } = sim.params;
  if (algorithm === "token-bucket") {
    return `${CONFIG_NAMES.maxTokens} ${tokenBucket.maxTokens}  ${CONFIG_NAMES.tokensPerFill} ${tokenBucket.tokensPerFill}  ${CONFIG_NAMES.fillIntervalMs} ${interval(tokenBucket.fillIntervalMs)}`;
  }
  if (algorithm === "fixed-window") return `requests_per_unit ${window.limit}  unit second`;
  return `limit ${window.limit}  windowMs ${window.windowMs}`;
}

/** One limiter: the lane in, its state against its limit, its decisions over time, two values. */
function LimiterRow({
  algorithm,
  sim,
  layout: L,
  sending,
  labelled,
}: {
  readonly algorithm: Algorithm;
  readonly sim: RateLimitingSimulation;
  readonly layout: Layout;
  readonly sending: number;
  readonly labelled: boolean;
}) {
  const copy = COPY[useLocale()];
  const cy = L.rows[algorithm];
  const { now } = sim;
  const level = limiterLevel(sim, algorithm);
  const last = recentCounts(sim, algorithm);
  const stateTone = gateTone(sim, algorithm);
  const windowed = algorithm !== "token-bucket";
  const gateLeft = L.gate.x - L.gate.w / 2;
  const gateRight = L.gate.x + L.gate.w / 2;
  const H = L.history;
  const passY = cy + L.passY;
  const rejectY = cy + L.rejectY;
  const inset = L.wide ? 14 : 9;

  const inLane: Point[] = [...L.entry(algorithm), [gateLeft, cy]];
  const passLane: Point[] = [
    [gateRight, passY],
    [H.x + H.w, passY],
  ];
  const rejectLane: Point[] = [
    [gateRight, rejectY],
    [H.x + H.w, rejectY],
  ];
  const passTrack: Point[] = [
    [H.x, passY],
    [H.x + H.w, passY],
  ];
  const rejectTrack: Point[] = [
    [H.x, rejectY],
    [H.x + H.w, rejectY],
  ];
  const levelTone: Tone = level.full ? "block" : "on";
  const caption = {
    "token-bucket": copy.tokens,
    "fixed-window": copy.counted,
    "sliding-window": copy.estimate,
  }[algorithm];
  const detail =
    algorithm === "token-bucket"
      ? `+${copy.rate((sim.params.tokenBucket.tokensPerFill * 1000) / sim.params.tokenBucket.fillIntervalMs)}`
      : algorithm === "fixed-window"
        ? copy.resetIn(Math.round((1 - (level.share ?? 0)) * sim.params.window.windowMs))
        : copy.weighted(level.previous ?? 0, level.share ?? 0, level.currentCount ?? 0);
  const bandTop = cy - (L.wide ? 20 : 16);
  const bandBottom = cy + (L.wide ? 24 : 20);

  return (
    <g data-limiter={algorithm}>
      <Label
        x={L.title.x}
        y={cy + L.title.dy}
        anchor="start"
        size={L.title.size}
        weight={650}
        tone="on"
      >
        {copy.algorithms[algorithm]}
        <tspan className="font-mono" fontSize={L.small} fontWeight={500} fill={MUTED}>
          {"  "}
          {L.wide ? `${copy.sources[algorithm]}  ${spec(sim, algorithm)}` : spec(sim, algorithm)}
        </tspan>
      </Label>

      {/* Lanes */}
      <Lane points={inLane} tone={sending > 0 ? "on" : "idle"} weight={1.6} />
      <TimeBand
        scale={H}
        from={0}
        to={1000}
        y1={bandTop}
        y2={bandBottom}
        tone="idle"
        opacity={0.18}
      />
      {windowed
        ? boundaryAges(now, sim.params.window.windowMs).map((age) => {
            const x = timeX(H, age);
            return (
              <path
                key={now - age}
                d={`M${x} ${bandTop}V${bandBottom}`}
                stroke={WIRE}
                strokeWidth={1.2}
                strokeDasharray="3 3"
              />
            );
          })
        : null}
      <Lane points={passLane} tone={last.allowed > 0 ? "on" : "idle"} weight={1.4} arrow={false} />
      <Lane
        points={rejectLane}
        tone={last.rejected > 0 ? "block" : "idle"}
        weight={1}
        dashed
        arrow={false}
      />

      {/* The limiter and what it holds */}
      <Node
        x={L.gate.x}
        y={cy}
        w={L.gate.w}
        h={L.gate.h}
        role="gate"
        radius={10}
        {...(stateTone ? { tone: stateTone } : {})}
      />
      <Label x={gateLeft + inset} y={cy - L.gate.h * 0.26} anchor="start" size={L.small}>
        {caption}
      </Label>
      <Label
        x={gateRight - inset}
        y={cy - L.gate.h * 0.26}
        anchor="end"
        size={L.wide ? 13 : 11}
        weight={650}
        tone={levelTone}
        mono
      >
        {`${level.value}/${level.slots}`}
      </Label>
      <LevelCells
        x={gateLeft + inset}
        y={cy - L.gate.h * 0.1}
        w={L.gate.w - inset * 2}
        h={L.wide ? 13 : 10}
        slots={level.slots}
        parts={level.parts}
        gap={L.wide ? 2 : 1.5}
        {...(level.full ? { tone: "block" as const } : {})}
      />
      <Label x={gateRight - inset} y={cy + L.gate.h * 0.32} anchor="end" size={L.small - 1} mono>
        {detail}
      </Label>

      {/* Packets: requests on their way in, then every decision of the last 3 s by age */}
      {L.wide
        ? flowDots(sending, now, HOP_MS).map((t, i) => (
            <Packet key={`in${i}`} points={inLane} t={t} r={L.packetR} />
          ))
        : null}
      {decisions(sim, algorithm).map((d) =>
        d.allowed ? (
          <Packet key={d.id} points={passTrack} t={d.age / H.maxMs} r={L.packetR} />
        ) : (
          <Packet
            key={d.id}
            points={rejectTrack}
            t={d.age / H.maxMs}
            r={L.packetR}
            tone="block"
            mark="x"
          />
        ),
      )}

      {/* Step badges over the packets */}
      <StepBadge
        x={L.wide ? 154 : gateLeft - 2}
        y={L.wide ? cy : cy - L.gate.h / 2 - 2}
        n={1}
        r={L.badgeR}
        tone={sending > 0 ? "on" : "idle"}
        {...(labelled && L.wide ? { label: copy.steps.arrive, labelAt: "below" as const } : {})}
      />
      <StepBadge
        x={L.wide ? L.gate.x : L.gate.x - L.gate.w * 0.25}
        y={cy + L.gate.h / 2}
        n={2}
        r={L.badgeR}
        tone={stateTone ?? (sending > 0 ? "on" : "idle")}
        {...(labelled && L.wide ? { label: copy.steps.decide, labelAt: "below" as const } : {})}
      />
      <StepBadge
        x={gateRight + (L.wide ? 16 : 10)}
        y={passY}
        n={3}
        r={L.badgeR}
        tone={last.allowed > 0 ? "on" : "idle"}
        {...(labelled && L.wide ? { label: copy.steps.pass, labelAt: "above" as const } : {})}
      />

      {/* The two values that matter, next to the decisions they count */}
      <ValueLabel
        x={L.passed.x}
        y={cy + L.passed.dy}
        size={L.passed.size}
        captionSize={L.caption}
        caption={copy.passed}
        sub={copy.peak(sim.peakPerSecond[algorithm])}
        anchor="start"
        value={last.allowed}
        tone="on"
      />
      {L.wide ? (
        <ValueLabel
          x={L.rejected.x}
          y={cy + L.rejected.dy}
          size={L.rejected.size}
          captionSize={L.caption}
          caption={copy.rejected}
          anchor="start"
          value={last.rejected}
          tone={last.rejected > 0 ? "block" : "idle"}
        />
      ) : (
        <Label
          x={L.rejected.x}
          y={cy + L.rejected.dy}
          anchor="start"
          size={L.rejected.size}
          weight={650}
          tone={last.rejected > 0 ? "block" : "idle"}
          mono
        >
          {copy.rejectedCount(last.rejected)}
        </Label>
      )}
    </g>
  );
}
