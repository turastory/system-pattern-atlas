import { useRef, useState } from "react";

import { COPY } from "@/entities/pattern/catalog/retry-budget/copy";
import {
  DEFAULT_PARAMS,
  RetryBudgetSimulation,
  TICK_MS,
  type BudgetKind,
  type SimulationParams,
} from "@/entities/pattern/catalog/retry-budget/simulation";
import {
  bucketSegments,
  failureCell,
  gauge,
  laneDots,
  laneTones,
  recentBuckets,
  recentRates,
} from "@/entities/pattern/catalog/retry-budget/stage";
import { useLocale } from "@/shared/i18n/locale";
import { BandRow, BarStrip, Legend, LineStrip, StripAxis } from "@/shared/sim/charts";
import {
  Diagram,
  Label,
  Lane,
  loadWeight,
  LoopMark,
  Meter,
  Node,
  Packet,
  StepBadge,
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
} from "@/shared/sim/panel";
import type { Tone } from "@/shared/sim/palette";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

const OUTAGE_MS = 2000;
const CHART_BUCKETS = 40; // 20 s of 0.5 s buckets
const FAILURE_OPTIONS = [0, 5, 20, 50, 100] as const;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Positions for one diagram size. Lanes run caller, budget, backend and back. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly client: Box;
  readonly gate: Box;
  readonly backend: Box;
  readonly callLane: readonly Point[];
  readonly attemptLane: readonly Point[];
  readonly replyLane: readonly Point[];
  readonly resultLane: readonly Point[];
  readonly suppressLane: readonly Point[];
  readonly nodeFont: number;
  readonly glyphScale: number;
  readonly packetR: number;
  readonly caption: number;
  readonly success: { readonly at: Point; readonly size: number; readonly anchor: Anchor };
  readonly perCall: { readonly at: Point; readonly size: number; readonly anchor: Anchor };
  readonly level: { readonly at: Point; readonly size: number; readonly anchor: Anchor };
  readonly meter: {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
  };
  readonly gateState: { readonly at: Point; readonly anchor: Anchor };
  readonly callRate: { readonly at: Point; readonly anchor: Anchor };
  readonly attemptRate: { readonly at: Point; readonly size: number; readonly anchor: Anchor };
  readonly retryRate: { readonly at: Point; readonly anchor: Anchor };
  readonly suppressed: { readonly at: Point; readonly size: number; readonly anchor: Anchor };
  readonly loop: Point;
  readonly maxAttempts: { readonly at: Point; readonly anchor: Anchor };
  readonly badges: {
    readonly attempt: Point;
    readonly reply: Point;
    readonly check: Point;
    readonly retry: Point;
  };
  /** Step names beside the badges (wide layout only). */
  readonly badgeLabels: boolean;
}

type Anchor = "start" | "middle" | "end";

/** Horizontal: caller at the left, the budget in the middle, the backend at the right. */
function wideLayout(): Layout {
  const y = 184;
  const client: Box = { x: 120, y, w: 140, h: 84 };
  const gate: Box = { x: 500, y, w: 170, h: 84 };
  const backend: Box = { x: 880, y, w: 140, h: 84 };
  const out = y - 14;
  const back = y + 14;
  const right = (box: Box) => box.x + box.w / 2;
  const left = (box: Box) => box.x - box.w / 2;
  return {
    width: 1000,
    height: 290,
    client,
    gate,
    backend,
    callLane: [
      [right(client) + 4, out],
      [left(gate) - 6, out],
    ],
    attemptLane: [
      [right(gate) + 4, out],
      [left(backend) - 6, out],
    ],
    replyLane: [
      [left(backend) - 4, back],
      [right(gate) + 6, back],
    ],
    resultLane: [
      [left(gate) - 4, back],
      [right(client) + 6, back],
    ],
    suppressLane: [
      [gate.x, y + gate.h / 2 + 3],
      [gate.x, 262],
    ],
    nodeFont: 14,
    glyphScale: 1.15,
    packetR: 5,
    caption: 13,
    success: { at: [client.x, 62], size: 38, anchor: "middle" },
    perCall: { at: [backend.x, 62], size: 38, anchor: "middle" },
    level: { at: [gate.x, 50], size: 38, anchor: "middle" },
    meter: { x: gate.x - 120, y: 86, w: 240, h: 8 },
    gateState: { at: [gate.x + 130, 90], anchor: "start" },
    callRate: { at: [338, out - 18], anchor: "middle" },
    attemptRate: { at: [742, out - 20], size: 22, anchor: "middle" },
    retryRate: { at: [662, back + 22], anchor: "middle" },
    suppressed: { at: [gate.x + 16, 264], size: 24, anchor: "start" },
    loop: [right(client) - 16, y - client.h / 2 + 15],
    maxAttempts: { at: [client.x, y + client.h / 2 + 18], anchor: "middle" },
    badges: {
      attempt: [236, out],
      reply: [770, back],
      check: [gate.x - gate.w / 2 + 20, y - gate.h / 2 + 20],
      retry: [636, out],
    },
    badgeLabels: true,
  };
}

/** Vertical for narrow stages: caller on top, the backend at the bottom, numbers at the right. */
function narrowLayout(): Layout {
  const x = 124;
  const client: Box = { x, y: 66, w: 150, h: 60 };
  const gate: Box = { x, y: 250, w: 150, h: 60 };
  const backend: Box = { x, y: 434, w: 150, h: 60 };
  const down = x - 16;
  const up = x + 16;
  const bottom = (box: Box) => box.y + box.h / 2;
  const top = (box: Box) => box.y - box.h / 2;
  return {
    width: 400,
    height: 476,
    client,
    gate,
    backend,
    callLane: [
      [down, bottom(client) + 3],
      [down, top(gate) - 5],
    ],
    attemptLane: [
      [down, bottom(gate) + 3],
      [down, top(backend) - 5],
    ],
    replyLane: [
      [up, top(backend) - 3],
      [up, bottom(gate) + 5],
    ],
    resultLane: [
      [up, top(gate) - 3],
      [up, bottom(client) + 5],
    ],
    suppressLane: [
      [x - client.w / 2 - 3, gate.y],
      [12, gate.y],
    ],
    nodeFont: 13,
    glyphScale: 0.8,
    packetR: 4,
    caption: 12,
    success: { at: [390, 64], size: 26, anchor: "end" },
    perCall: { at: [390, 432], size: 26, anchor: "end" },
    level: { at: [390, 222], size: 26, anchor: "end" },
    meter: { x: 226, y: 246, w: 164, h: 10 },
    gateState: { at: [390, 284], anchor: "end" },
    callRate: { at: [down - 8, 158], anchor: "end" },
    attemptRate: { at: [up + 10, 334], size: 18, anchor: "start" },
    retryRate: { at: [up + 10, 354], anchor: "start" },
    suppressed: { at: [12, 318], size: 18, anchor: "start" },
    loop: [x + client.w / 2 - 13, client.y - client.h / 2 + 12],
    maxAttempts: { at: [x, 18], anchor: "middle" },
    badges: {
      attempt: [down, 136],
      reply: [up, 392],
      check: [x - gate.w / 2 + 16, gate.y - gate.h / 2 + 15],
      retry: [down, 296],
    },
    badgeLabels: false,
  };
}

const seconds = (ms: number) => (ms / 1000).toFixed(1);

/**
 * Runs the whole ticks in `ms`, setting the failure rate before each, and returns the time left
 * over for the next frame.
 */
function runTicks(
  sim: RetryBudgetSimulation,
  ms: number,
  failureRateAt: (now: number) => number,
): number {
  let left = ms;
  while (left >= TICK_MS) {
    left -= TICK_MS;
    sim.failureRate = failureRateAt(sim.now);
    sim.advance(TICK_MS);
  }
  return left;
}

export function RetryBudgetDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState(DEFAULT_PARAMS);
  const [failurePercent, setFailurePercent] = useState(0);
  const [outageUntil, setOutageUntil] = useState<number | null>(null);
  // The model is mutable; `clock` re-renders after each change to it.
  const [sim, setSim] = useState(() => new RetryBudgetSimulation(DEFAULT_PARAMS));
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const outageLeft = outageUntil !== null && sim.now < outageUntil ? outageUntil - sim.now : 0;
  const level = gauge(sim);
  const rates = recentRates(sim);
  // The ratio budget hovers near zero while it refuses, so its refusals mark it closed too.
  const closed =
    (level?.closed ?? false) || (level?.threshold === null && rates.retriesSuppressed > 0);
  const status: StageStatus | null =
    outageLeft > 0
      ? { text: copy.status.outage(seconds(outageLeft)), tone: "fail" }
      : failurePercent > 0
        ? closed
          ? { text: copy.status.closed, tone: "block" }
          : { text: copy.status.failing(failurePercent), tone: "fail" }
        : closed
          ? { text: copy.status.refilling, tone: "probe" }
          : null;

  // The model moves in whole 100 ms ticks; frames are shorter, so carry the remainder. The
  // failure rate is set before every tick so an outage starts and ends on time.
  const carry = useRef(0);
  // Time the stage has run, frames included, so dots move smoothly between ticks.
  const [clock, setClock] = useState(0);
  useStageClock(
    (ms) => {
      carry.current = runTicks(sim, carry.current + ms, (now) =>
        outageUntil !== null && now < outageUntil ? 1 : failurePercent / 100,
      );
      setClock((value) => value + ms);
    },
    sim.now,
    status,
  );

  /** The budget and the retry policy are built once per run, so changing them restarts it. */
  const restart = (change: Partial<SimulationParams>) => {
    const next = { ...params, ...change };
    setParams(next);
    setOutageUntil(null);
    carry.current = 0;
    setClock(0);
    setSim(new RetryBudgetSimulation(next));
  };

  const L = narrow ? narrowLayout() : wideLayout();
  const tones = laneTones(rates);
  const success = sim.successRate(Math.max(0, sim.now - 1000), sim.now);
  const animNow = clock;
  const retryShare = rates.attempts === 0 ? 0 : rates.retriesAllowed / rates.attempts;
  const failShare = rates.attempts === 0 ? 0 : rates.failed / rates.attempts;
  const failedCalls = rates.calls === 0 ? 0 : Math.min(1, rates.callsFailed / rates.calls);

  const buckets = recentBuckets(sim, CHART_BUCKETS);
  const barMax = sim.params.callsPerSecond * sim.params.maxAttempts;
  const levelMax = level?.max ?? 1;
  const levels = buckets.map((bucket) => (bucket ? bucket.level : levelMax));

  const gateTone: Tone | undefined = !level ? undefined : closed ? "block" : undefined;
  const checkTone: Tone = !level
    ? "idle"
    : rates.retriesSuppressed > 0
      ? "block"
      : rates.retriesAllowed > 0
        ? "probe"
        : "idle";

  /** Dots on a lane; the first `share` of them in `tone`, the rest healthy. */
  const dots = (
    key: string,
    points: readonly Point[],
    rate: number,
    share: number,
    tone: Tone,
    mark?: "x",
  ) =>
    laneDots(rate, animNow).map((dot) => {
      const marked = dot.index < Math.round(dot.count * share);
      return (
        <Packet
          key={`${key}${dot.index}`}
          points={points}
          t={dot.t}
          tone={marked ? tone : "on"}
          r={L.packetR}
          {...(marked && mark ? { mark } : {})}
        />
      );
    });

  return (
    <section aria-label={copy.title} className="grid w-full gap-4 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1100px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Lanes */}
          <Lane
            points={L.callLane}
            tone={rates.calls === 0 ? "idle" : "on"}
            weight={loadWeight(rates.calls, 80, 1.6, 4)}
            arrow
          />
          <Lane
            points={L.attemptLane}
            tone={tones.out}
            weight={loadWeight(rates.attempts, 80, 1.6, narrow ? 5 : 6)}
            arrow
          />
          <Lane points={L.replyLane} tone={tones.back} arrow />
          <Lane
            points={L.resultLane}
            tone={failedCalls > 0 ? "fail" : rates.calls === 0 ? "idle" : "on"}
            arrow
          />
          {level ? (
            <Lane
              points={L.suppressLane}
              tone={tones.suppressed}
              weight={loadWeight(rates.retriesSuppressed, 80, 1.4, 4)}
              dashed={rates.retriesSuppressed === 0}
              arrow
            />
          ) : null}

          {/* Nodes */}
          <Node
            {...L.client}
            role="client"
            glyph="client"
            label={copy.client}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />
          <LoopMark
            x={L.loop[0]}
            y={L.loop[1]}
            size={narrow ? 11 : 14}
            tone={rates.retriesAllowed > 0 ? "probe" : "idle"}
          />
          <Node
            {...L.gate}
            role="gate"
            label={level ? copy.budget : copy.noBudget}
            tone={gateTone}
            fontSize={L.nodeFont}
          />
          <Node
            {...L.backend}
            role="service"
            glyph="service"
            label={copy.backend}
            tone={failShare >= 0.5 ? "fail" : undefined}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />

          {/* Traffic */}
          {dots("c", L.callLane, rates.calls, 0, "on")}
          {dots("a", L.attemptLane, rates.attempts, retryShare, "probe")}
          {dots("r", L.replyLane, rates.attempts, failShare, "fail", "x")}
          {dots("f", L.resultLane, rates.calls, failedCalls, "fail", "x")}
          {level ? dots("s", L.suppressLane, rates.retriesSuppressed, 1, "block", "x") : null}

          {/* Steps, in order */}
          <StepBadge
            x={L.badges.attempt[0]}
            y={L.badges.attempt[1]}
            n={1}
            tone={rates.calls > 0 ? "on" : "idle"}
            r={narrow ? 10 : 12}
            {...(L.badgeLabels ? { label: copy.steps.attempt } : {})}
          />
          <StepBadge
            x={L.badges.reply[0]}
            y={L.badges.reply[1]}
            n={2}
            tone={rates.failed > 0 ? "fail" : "idle"}
            r={narrow ? 10 : 12}
            {...(L.badgeLabels ? { label: copy.steps.reply, labelAt: "below" as const } : {})}
          />
          <StepBadge
            x={L.badges.check[0]}
            y={L.badges.check[1]}
            n={3}
            tone={checkTone}
            r={narrow ? 10 : 12}
          />
          <StepBadge
            x={L.badges.retry[0]}
            y={L.badges.retry[1]}
            n={4}
            tone={rates.retriesAllowed > 0 ? "probe" : "idle"}
            r={narrow ? 10 : 12}
            {...(L.badgeLabels ? { label: copy.steps.retry } : {})}
          />

          {/* Values next to what they measure */}
          <ValueLabel
            x={L.success.at[0]}
            y={L.success.at[1]}
            size={L.success.size}
            captionSize={L.caption}
            anchor={L.success.anchor}
            caption={copy.callSuccess}
            value={success === -1 ? "-" : `${Math.round(success * 100)}%`}
            tone={success === -1 ? "idle" : success < 0.99 ? "fail" : "on"}
          />
          <Label
            x={L.maxAttempts.at[0]}
            y={L.maxAttempts.at[1]}
            anchor={L.maxAttempts.anchor}
            size={L.caption - 1}
            weight={500}
            tone="idle"
            mono
          >
            maxAttempts {sim.params.maxAttempts}
          </Label>
          <Label
            x={L.callRate.at[0]}
            y={L.callRate.at[1]}
            anchor={L.callRate.anchor}
            size={L.caption}
            weight={500}
            mono
          >
            {rates.calls}/s
          </Label>
          <Label
            x={L.attemptRate.at[0]}
            y={L.attemptRate.at[1]}
            anchor={L.attemptRate.anchor}
            size={L.attemptRate.size}
            weight={650}
            tone={tones.out === "block" ? "block" : rates.attempts === 0 ? "idle" : "on"}
            mono
          >
            {rates.attempts}/s
          </Label>
          <Label
            x={L.retryRate.at[0]}
            y={L.retryRate.at[1]}
            anchor={L.retryRate.anchor}
            size={L.caption}
            weight={500}
            tone={rates.retriesAllowed > 0 ? "probe" : "idle"}
            mono
          >
            {copy.retriesAllowed(rates.retriesAllowed)}
          </Label>
          <ValueLabel
            x={L.perCall.at[0]}
            y={L.perCall.at[1]}
            size={L.perCall.size}
            captionSize={L.caption}
            anchor={L.perCall.anchor}
            caption={copy.perCall}
            value={rates.calls === 0 ? "-" : `×${rates.perCall.toFixed(2)}`}
            tone={rates.perCall > 1.2 ? "block" : "on"}
          />

          {/* The budget: level, bar and the line where retries stop */}
          {level ? (
            <>
              <ValueLabel
                x={L.level.at[0]}
                y={L.level.at[1]}
                size={L.level.size}
                captionSize={L.caption}
                anchor={L.level.anchor}
                caption={level.threshold === null ? copy.retriesLeft : copy.tokens}
                value={
                  level.threshold === null
                    ? Math.floor(level.value)
                    : `${level.value.toFixed(1)}/${level.max}`
                }
                tone={closed ? "block" : "on"}
              />
              <Meter
                {...L.meter}
                value={level.value / level.max}
                {...(level.threshold === null
                  ? {}
                  : { threshold: level.threshold, thresholdLabel: copy.threshold })}
                tone={closed ? "block" : "on"}
                labelSize={narrow ? 10 : 11}
              />
              <Label
                x={L.gateState.at[0]}
                y={L.gateState.at[1]}
                anchor={L.gateState.anchor}
                size={L.caption - 1}
                weight={600}
                tone={closed ? "block" : "idle"}
              >
                {closed ? copy.retriesClosed : copy.retriesOpen}
              </Label>
              <ValueLabel
                x={L.suppressed.at[0]}
                y={L.suppressed.at[1]}
                size={L.suppressed.size}
                captionSize={L.caption - 1}
                anchor={L.suppressed.anchor}
                caption={copy.suppressed}
                value={`${rates.retriesSuppressed}/s`}
                tone={rates.retriesSuppressed > 0 ? "block" : "idle"}
              />
            </>
          ) : null}
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-1.5">
          {level ? (
            <>
              <StripAxis top={level.threshold === null ? levelMax : level.max} height={26} />
              <LineStrip
                title={copy.levelTitle}
                max={levelMax}
                height={26}
                series={[
                  ...(level.threshold === null
                    ? []
                    : [
                        {
                          values: levels.map(() => (level.threshold ?? 0) * levelMax),
                          tone: "idle" as const,
                          weight: 1,
                          dashed: true,
                        },
                      ]),
                  { values: levels, tone: "on", weight: 1.8 },
                ]}
              />
            </>
          ) : null}
          <StripAxis top={`${barMax}/s`} height={40} />
          <div className="grid gap-1">
            <BarStrip
              title={copy.chartTitle}
              max={barMax}
              height={40}
              gap={2}
              columns={buckets.map((bucket) =>
                bucket ? { segments: bucketSegments(bucket) } : null,
              )}
            />
            <BandRow cells={buckets.map(failureCell)} height={5} gap={2} />
          </div>
          <span />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Legend
              items={[
                ...(level
                  ? [{ label: copy.legendLevel, tone: "on" as const, shape: "line" as const }]
                  : []),
                { label: copy.legendFirst, tone: "on" },
                { label: copy.legendRetry, tone: "probe" },
                { label: copy.legendSuppressed, tone: "block" },
                { label: copy.legendFailed, tone: "fail" },
              ]}
            />
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
              {copy.modelSpec}
              <InfoTip text={copy.modelTip} />
            </span>
          </div>
        </div>

        <div className="mt-3 border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0, 1fr) minmax(0, 1.5fr) minmax(0, 0.8fr)">
            <ControlColumn title={copy.backendTitle}>
              <ChoiceControl
                label={copy.failure}
                tip={copy.failureTip}
                value={failurePercent}
                options={FAILURE_OPTIONS.map((value) => ({ value, label: `${value}%` }))}
                onChange={setFailurePercent}
              />
              <div>
                <ActionButton
                  tone="fail"
                  disabled={outageLeft > 0}
                  onClick={() => setOutageUntil(sim.now + OUTAGE_MS)}
                >
                  {copy.outage(OUTAGE_MS / 1000)}
                </ActionButton>
              </div>
            </ControlColumn>
            <ControlColumn title={copy.budgetTitle} restarts tip={copy.kindTip}>
              <ChoiceControl<BudgetKind>
                label={copy.kind}
                param={
                  params.budget === "grpc"
                    ? "retryThrottling"
                    : params.budget === "ratio"
                      ? "RetryBudget"
                      : undefined
                }
                value={params.budget}
                options={(["none", "grpc", "ratio"] as const).map((value) => ({
                  value,
                  label: copy.kindName[value],
                }))}
                onChange={(value) => restart({ budget: value })}
              />
              {params.budget === "grpc" ? (
                <div className="grid grid-cols-2 gap-x-5 gap-y-3">
                  <RangeControl
                    label={copy.maxTokens}
                    param="maxTokens"
                    tip={copy.maxTokensTip}
                    value={params.retryThrottling.maxTokens}
                    min={10}
                    max={200}
                    step={10}
                    onChange={(value) =>
                      restart({ retryThrottling: { ...params.retryThrottling, maxTokens: value } })
                    }
                  />
                  <RangeControl
                    label={copy.tokenRatio}
                    param="tokenRatio"
                    tip={copy.tokenRatioTip}
                    value={params.retryThrottling.tokenRatio}
                    min={0.05}
                    max={1}
                    step={0.05}
                    format={(value) => value.toFixed(2)}
                    onChange={(value) =>
                      restart({
                        retryThrottling: {
                          ...params.retryThrottling,
                          tokenRatio: Math.round(value * 100) / 100,
                        },
                      })
                    }
                  />
                </div>
              ) : params.budget === "ratio" ? (
                <div className="grid grid-cols-2 gap-x-5 gap-y-3">
                  <RangeControl
                    label={copy.percentCanRetry}
                    param="percentCanRetry"
                    tip={copy.percentCanRetryTip}
                    value={Math.round(params.retryBudget.percentCanRetry * 100)}
                    min={0}
                    max={50}
                    step={5}
                    format={(value) => `${value}%`}
                    onChange={(value) =>
                      restart({
                        retryBudget: { ...params.retryBudget, percentCanRetry: value / 100 },
                      })
                    }
                  />
                  <RangeControl
                    label={copy.minRetriesPerSec}
                    param="minRetriesPerSec"
                    tip={copy.minRetriesPerSecTip}
                    value={params.retryBudget.minRetriesPerSec}
                    min={0}
                    max={30}
                    step={5}
                    format={(value) => `${value}/s`}
                    onChange={(value) =>
                      restart({ retryBudget: { ...params.retryBudget, minRetriesPerSec: value } })
                    }
                  />
                  <span className="col-span-2 font-mono text-[11px] text-slate-400" translate="no">
                    ttl {params.retryBudget.ttlMs / 1000}s
                  </span>
                </div>
              ) : (
                <span className="font-mono text-[11px] text-slate-400">{copy.noBudgetSpec}</span>
              )}
            </ControlColumn>
            <ControlColumn title={copy.policyTitle} restarts>
              <RangeControl
                label={copy.maxAttempts}
                param="maxAttempts"
                tip={copy.maxAttemptsTip}
                value={params.maxAttempts}
                min={1}
                max={5}
                onChange={(value) => restart({ maxAttempts: value })}
              />
            </ControlColumn>
          </ControlColumns>
        </div>
      </div>
    </section>
  );
}
