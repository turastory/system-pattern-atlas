import { useRef, useState } from "react";
import { Link } from "react-router";

import { findPatternBySlug } from "@/entities/pattern/catalog";
import { COPY } from "@/entities/pattern/catalog/metastable-failure/copy";
import {
  CONFIG_NAMES,
  MetastableFailureSimulation,
  QUEUE_LIMIT,
  RETRY_PARAMS,
  SIM_CODEL,
  TICK_MS,
  type Trigger,
} from "@/entities/pattern/catalog/metastable-failure/simulation";
import {
  BAND_TONE,
  bandRuns,
  bucketBand,
  finishedBuckets,
  laneDots,
  Operator,
  perSecond,
  retryRate,
  stagePhase,
} from "@/entities/pattern/catalog/metastable-failure/stage";
import { patternPath } from "@/entities/pattern/model/pattern";
import { ENVOY_RETRY_BUDGET_DEFAULTS } from "@/snippets/metastable-failure/overload";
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
import { curve, type Point } from "@/shared/sim/geometry";
import {
  ActionButton,
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  InfoTip,
  RangeControl,
  SwitchControl,
} from "@/shared/sim/panel";
import { toneColor, type Tone } from "@/shared/sim/palette";
import { Sparkline } from "@/shared/sim/sparkline";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

const CHART_BUCKETS = 60; // 30 s of 0.5 s buckets
const CUT = { loadPerSecond: 100, durationMs: 4000 } as const;
const TRIGGERS: Record<Trigger["kind"], { factor: number; durationMs: number }> = {
  capacity: { factor: 0, durationMs: 2000 },
  load: { factor: 1.5, durationMs: 3000 },
};
/** A ChoiceControl header whose config name may shrink instead of leaving its column. */
const CHOICE_FIT = "[&_span[id]]:min-w-0";
const RELATED = ["retry-storm", "cascading-failure", "load-shedding"] as const;

const seconds = (ms: number) => (ms / 1000).toFixed(1);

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
  readonly users: Box;
  readonly app: Box;
  readonly db: Box;
  readonly nodeFont: number;
  readonly glyphScale: number;
  readonly inLane: Point[];
  readonly forward: Point[];
  readonly back: Point[];
  readonly loop: Point[];
  readonly rateSize: number;
  readonly inRate: Point;
  readonly forwardRate: Point;
  /** Where "answered in time" goes, or null when there is no room. */
  readonly inTime: Point | null;
  readonly small: number;
  readonly caption: number;
  readonly value: number;
  readonly goodput: Point;
  readonly dbValue: Point;
  readonly spec: readonly Point[];
  readonly hidden: {
    readonly at: Point;
    readonly anchor: "start" | "middle";
    readonly split: boolean;
  };
  readonly badgeR: number;
  /** Badge centre and where its text starts (text left of nothing, anchored start) or sits below. */
  readonly badges: readonly { at: Point; text: Point; anchor: "start" | "middle" }[];
  readonly queue: Box & { readonly label: Point };
  readonly box: Box & { readonly caption: Point };
  readonly chart: Box & { readonly labelY: number };
  readonly packetR: number;
}

const WIDE: Layout = (() => {
  const y = 160;
  const h = 72;
  const users = { x: 90, y, w: 120, h };
  const app = { x: 470, y, w: 150, h };
  const db = { x: 850, y, w: 150, h };
  const bottom = y + h / 2;
  return {
    width: 1000,
    height: 400,
    users,
    app,
    db,
    nodeFont: 14,
    glyphScale: 1.05,
    inLane: [
      [154, y],
      [389, y],
    ],
    forward: [
      [549, y - 10],
      [769, y - 10],
    ],
    back: [
      [771, y + 14],
      [551, y + 14],
    ],
    loop: curve([505, bottom + 2], [530, 290], [410, 290], [435, bottom + 2], 24),
    rateSize: 22,
    inRate: [271, y - 24],
    forwardRate: [659, y - 34],
    inTime: [660, y + 32],
    small: 13,
    caption: 13,
    value: 40,
    goodput: [90, 70],
    dbValue: [850, 70],
    spec: [[470, 102]],
    hidden: { at: [90, bottom + 18], anchor: "middle", split: false },
    badgeR: 11,
    badges: [
      { at: [787, 106], text: [804, 106], anchor: "start" },
      { at: [791, 248], text: [808, 248], anchor: "start" },
      { at: [470, 267], text: [508, 267], anchor: "start" },
      { at: [791, 288], text: [808, 288], anchor: "start" },
    ],
    queue: { x: 785, y: 222, w: 100, h: 12, label: [892, 228] },
    box: { x: 400, y: 210, w: 588, h: 94, caption: [412, 292] },
    chart: { x: 70, y: 332, w: 915, h: 60, labelY: 321 },
    packetR: 4.5,
  };
})();

const NARROW: Layout = (() => {
  const y = 130;
  const h = 56;
  const bottom = y + h / 2;
  return {
    width: 400,
    height: 362,
    users: { x: 40, y, w: 64, h },
    app: { x: 190, y, w: 96, h },
    db: { x: 340, y, w: 100, h },
    nodeFont: 11,
    glyphScale: 0.7,
    inLane: [
      [74, y],
      [138, y],
    ],
    forward: [
      [242, y - 10],
      [286, y - 10],
    ],
    back: [
      [288, y + 12],
      [244, y + 12],
    ],
    loop: curve([210, bottom + 2], [228, 232], [152, 232], [170, bottom + 2], 24),
    rateSize: 14,
    inRate: [106, y - 18],
    forwardRate: [264, y - 30],
    inTime: null,
    small: 11,
    caption: 11,
    value: 24,
    goodput: [40, 46],
    dbValue: [340, 46],
    spec: [
      [190, 64],
      [190, 78],
    ],
    hidden: { at: [4, bottom + 14], anchor: "start", split: true },
    badgeR: 8,
    badges: [
      { at: [256, 80], text: [268, 80], anchor: "start" },
      { at: [256, 200], text: [268, 200], anchor: "start" },
      { at: [190, 214], text: [190, 231], anchor: "middle" },
      { at: [256, 226], text: [268, 226], anchor: "start" },
    ],
    queue: { x: 256, y: 170, w: 70, h: 8, label: [332, 174] },
    box: { x: 120, y: 166, w: 276, h: 100, caption: [128, 256] },
    chart: { x: 34, y: 298, w: 360, h: 54, labelY: 287 },
    packetR: 3,
  };
})();

/** A rough text width in user units, for placing band labels. */
function textWidth(text: string, size: number): number {
  let width = 0;
  for (const char of text) width += /[ㄱ-힝]/.test(char) ? size * 0.95 : size * 0.58;
  return width;
}

/**
 * Band labels in one row: each starts at its band, pushed right past the one before it and
 * left from the strip end; the oldest labels that still don't fit are dropped.
 */
function placeLabels<T extends { x: number; width: number }>(
  wanted: readonly T[],
  left: number,
  right: number,
  gap = 8,
): T[] {
  for (let first = 0; first < wanted.length; first += 1) {
    const items = wanted.slice(first).map((item) => ({ ...item }));
    for (let index = 1; index < items.length; index += 1) {
      const before = items[index - 1] as T;
      const item = items[index] as T;
      item.x = Math.max(item.x, before.x + before.width + gap);
    }
    let limit = right;
    for (let index = items.length - 1; index >= 0; index -= 1) {
      const item = items[index] as T;
      item.x = Math.min(item.x, limit - item.width);
      limit = item.x - gap;
    }
    if ((items[0] as T).x >= left) return items;
  }
  return [];
}

function newRun() {
  return { sim: new MetastableFailureSimulation(RETRY_PARAMS), operator: new Operator() };
}

export function MetastableFailureDemo() {
  const copy = COPY[useLocale()];
  const [load, setLoad] = useState(RETRY_PARAMS.loadPerSecond);
  const [triggerKind, setTriggerKind] = useState<Trigger["kind"]>("capacity");
  const [numRetries, setNumRetries] = useState(RETRY_PARAMS.numRetries);
  const [isBudget, setIsBudget] = useState(false);
  const [isCodel, setIsCodel] = useState(false);
  // The model is mutable; `frame` re-renders after each change to it.
  const [run] = useState(newRun);
  const [, setFrame] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;
  const controlsRef = useRef<HTMLDivElement>(null);
  const isFourColumns = useStageWidth(controlsRef) >= 1000;
  const { sim, operator } = run;
  const rerender = () => setFrame((frame) => frame + 1);

  const phase = stagePhase(sim, operator);
  const status: StageStatus | null =
    phase.kind === "vulnerable"
      ? { text: copy.status.vulnerable, tone: "block" }
      : phase.kind === "trigger"
        ? { text: copy.status.trigger(seconds(phase.leftMs)), tone: "fail" }
        : phase.kind === "cut"
          ? { text: copy.status.cut(seconds(phase.leftMs)), tone: "probe" }
          : phase.kind === "stuck"
            ? { text: copy.status.stuck(seconds(phase.sinceMs)), tone: "fail" }
            : phase.kind === "recovered"
              ? { text: copy.status.recovered, tone: "ok" }
              : null;

  // The model moves in whole 100 ms ticks; frames are shorter, so carry the remainder.
  const carry = useRef(0);
  useStageClock(
    (ms) => {
      carry.current += ms;
      const whole = Math.floor(carry.current / TICK_MS) * TICK_MS;
      carry.current -= whole;
      if (whole > 0) operator.advance(sim, whole);
      rerender();
    },
    sim.now,
    status,
  );

  const L = narrow ? NARROW : WIDE;
  const rates = sim.rates(1000);
  const organic = Math.round(sim.organicLoad);
  const capacity = sim.params.capacityPerSecond;
  const capacityNow = Math.round(sim.capacityNow);
  const retries = retryRate(sim);
  const arrivals = Math.round(rates.queries);
  const goodput = Math.round(rates.goodput);
  const hidden = Math.round(sim.hiddenCapacity());
  const cutting = operator.cutting(sim.now);
  const afterTrigger = sim.triggers.length > 0;
  const failing = afterTrigger && phase.kind !== "recovered" && goodput < organic * 0.95;
  const overloaded = arrivals > capacityNow;
  const waitedMs = sim.headDelayMs;
  const timeoutMs = sim.params.perTryTimeoutMs;
  const late = waitedMs > timeoutMs;
  const sustaining = afterTrigger && (late || rates.wasted > 0) && phase.kind !== "trigger";
  const triggerNow = phase.kind === "trigger" ? phase.trigger.kind : null;

  // Step badges: 1 the trigger, 2 to 4 the loop that keeps the failure going.
  const steps: { tone: Tone; text: string }[] = [
    {
      tone: triggerNow ? "fail" : "idle",
      text: copy.steps[triggerNow ?? triggerKind],
    },
    {
      tone: late ? "block" : "idle",
      text: copy.steps.waited(seconds(waitedMs), String(timeoutMs / 1000)),
    },
    { tone: retries > 0 ? "block" : "idle", text: copy.steps.retries(retries) },
    {
      tone: rates.wasted > 0 ? "fail" : "idle",
      text: copy.steps.wasted(Math.round(rates.wasted)),
    },
  ];

  const queueShare = sim.queueLength / QUEUE_LIMIT;
  const queueTone: Tone = queueShare >= 0.9 ? "fail" : queueShare > 0.1 ? "block" : "on";
  const queueTones = Array.from(
    { length: Math.min(10, Math.ceil(queueShare * 10)) },
    () => queueTone,
  );

  // Timeline: the last 30 s of finished buckets, newest at the right.
  const buckets = finishedBuckets(sim, CHART_BUCKETS);
  const bands = buckets.map((bucket) => bucketBand(sim, operator.cuts, bucket));
  const arrivalsSeries = buckets.map((bucket) => perSecond(bucket.queries));
  const chartMax = Math.max(600, Math.ceil(Math.max(0, ...arrivalsSeries) / 100) * 100);
  const C = L.chart;
  const step = C.w / (CHART_BUCKETS - 1);
  const offset = CHART_BUCKETS - buckets.length;
  const bucketX = (index: number) => C.x + (offset + index) * step;
  const labels = placeLabels(
    bandRuns(bands).map((runOfBand) => {
      const text = copy.bands[runOfBand.band];
      return {
        x: Math.max(C.x, bucketX(runOfBand.first) - step / 2),
        width: textWidth(text, L.small - 1),
        text,
        tone: BAND_TONE[runOfBand.band],
      };
    }),
    C.x,
    C.x + C.w,
  );

  const B = L.badges;
  // ValueLabel's own caption sits within the value's text box; this one clears it.
  const captionOffset = L.value * 0.77 + L.caption * 0.7;

  return (
    <section aria-label={copy.title} className="grid w-full gap-4 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[960px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* The sustaining effect: the loop of steps 2 to 4 */}
          <rect
            x={L.box.x}
            y={L.box.y}
            width={L.box.w}
            height={L.box.h}
            rx={10}
            fill={sustaining ? toneColor("block") : "none"}
            fillOpacity={0.06}
            stroke={sustaining ? toneColor("block") : "var(--color-stage-grid, #d9dad6)"}
            strokeWidth={1.2}
            strokeDasharray="5 4"
          />
          <Label
            x={L.box.caption[0]}
            y={L.box.caption[1]}
            anchor="start"
            size={L.caption}
            weight={600}
            tone={sustaining ? "block" : "idle"}
          >
            {copy.sustain}
          </Label>

          {/* Lanes */}
          <Lane
            points={L.inLane}
            tone={cutting ? "probe" : "on"}
            weight={loadWeight(organic, 90, 1.4, narrow ? 4 : 6)}
          />
          <Lane
            points={L.forward}
            tone={arrivals > organic * 1.05 ? "block" : arrivals > 0 ? "on" : "idle"}
            weight={loadWeight(arrivals, 90, 1.4, narrow ? 4 : 7)}
          />
          <Lane
            points={L.back}
            tone={rates.served > 0 ? "on" : "idle"}
            weight={loadWeight(rates.served, 90, 1.2, narrow ? 4 : 6)}
          />
          <Lane
            points={L.loop}
            tone={retries > 0 ? "block" : "idle"}
            weight={loadWeight(retries, 90, 1.2, narrow ? 3.5 : 5)}
          />
          {laneDots(organic, sim.now).map((t, dot) => (
            <Packet key={`in${dot}`} points={L.inLane} t={t} r={L.packetR} />
          ))}
          {laneDots(arrivals, sim.now).map((t, dot) => (
            <Packet
              key={`fw${dot}`}
              points={L.forward}
              t={t}
              tone={arrivals > organic * 1.05 ? "block" : "on"}
              r={L.packetR}
            />
          ))}
          {laneDots(rates.served, sim.now).map((t, dot) => (
            <Packet key={`bk${dot}`} points={L.back} t={t} r={L.packetR} />
          ))}
          {laneDots(retries, sim.now, 40, 6, 1400).map((t, dot) => (
            <Packet key={`lp${dot}`} points={L.loop} t={t} tone="block" r={L.packetR} />
          ))}

          {/* Nodes */}
          <Node
            {...L.users}
            role="client"
            glyph="users"
            label={copy.users}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />
          <Node
            {...L.app}
            role="service"
            glyph="service"
            label={copy.app}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />
          <Node
            {...L.db}
            role="store"
            glyph="database"
            label={copy.db}
            tone={capacityNow < capacity || overloaded ? "fail" : undefined}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />

          {/* Rates on the lanes */}
          <Label
            x={L.inRate[0]}
            y={L.inRate[1]}
            size={L.rateSize}
            weight={650}
            tone={cutting ? "probe" : "on"}
            mono
          >
            {copy.perSecond(organic)}
          </Label>
          <Label
            x={L.forwardRate[0]}
            y={L.forwardRate[1]}
            size={L.rateSize}
            weight={650}
            tone={arrivals > organic * 1.05 ? "block" : arrivals > 0 ? "on" : "idle"}
            mono
          >
            {copy.perSecond(arrivals)}
          </Label>
          {L.inTime ? (
            <Label
              x={L.inTime[0]}
              y={L.inTime[1]}
              size={L.small - 1}
              weight={500}
              tone={rates.served === 0 && arrivals > 0 ? "fail" : "idle"}
              mono
            >
              {copy.inTime(Math.round(rates.served))}
            </Label>
          ) : null}
          {(narrow
            ? [
                `${CONFIG_NAMES.perTryTimeoutMs} ${timeoutMs / 1000}s`,
                `${CONFIG_NAMES.numRetries} ${sim.params.numRetries}`,
              ]
            : [
                `${CONFIG_NAMES.perTryTimeoutMs} ${timeoutMs / 1000}s  ${CONFIG_NAMES.numRetries} ${sim.params.numRetries}`,
              ]
          ).map((text, index) => (
            <Label
              key={index}
              x={L.spec[index]?.[0] ?? 0}
              y={L.spec[index]?.[1] ?? 0}
              size={L.small - 1}
              weight={500}
              mono
            >
              <tspan style={{ whiteSpace: "pre" }}>{text}</tspan>
            </Label>
          ))}

          {/* Users: goodput above, hidden capacity below */}
          <Label x={L.goodput[0]} y={L.goodput[1] - captionOffset} size={L.caption}>
            {copy.goodput}
          </Label>
          <ValueLabel
            x={L.goodput[0]}
            y={L.goodput[1]}
            size={L.value}
            value={copy.perSecond(goodput)}
            tone={failing ? "fail" : "on"}
          />
          {L.hidden.split ? (
            <>
              <Label x={L.hidden.at[0]} y={L.hidden.at[1]} anchor="start" size={L.small - 1}>
                {copy.hidden}
              </Label>
              <Label
                x={L.hidden.at[0]}
                y={L.hidden.at[1] + L.small + 5}
                anchor="start"
                size={L.small - 1}
                weight={600}
                tone={sim.params.loadPerSecond >= hidden ? "block" : "idle"}
                mono
              >
                {copy.perSecond(hidden)}
              </Label>
            </>
          ) : (
            <Label
              x={L.hidden.at[0]}
              y={L.hidden.at[1]}
              size={L.small - 1}
              weight={500}
              tone={sim.params.loadPerSecond >= hidden ? "block" : "idle"}
            >
              {copy.hidden}{" "}
              <tspan className="font-mono" fontWeight={600}>
                {copy.perSecond(hidden)}
              </tspan>
            </Label>
          )}

          {/* Database: arrivals against capacity above, queue below */}
          <Label x={L.dbValue[0]} y={L.dbValue[1] - captionOffset} size={L.caption}>
            {copy.dbLoad}
          </Label>
          <ValueLabel
            x={L.dbValue[0]}
            y={L.dbValue[1]}
            size={L.value}
            value={`${arrivals}/${capacityNow}`}
            tone={overloaded ? "fail" : "on"}
          />
          <Cells {...L.queue} slots={10} gap={1.5} tones={queueTones} />
          <Label
            x={L.queue.label[0]}
            y={L.queue.label[1]}
            anchor="start"
            size={L.small - 2}
            weight={500}
            tone={queueTone === "on" ? "idle" : queueTone}
            mono
          >
            {copy.queue(sim.queueLength)}
          </Label>

          {/* Step badges with their text */}
          {steps.map((item, index) => {
            const at = B[index];
            if (!at) return null;
            return (
              <g key={index}>
                <StepBadge x={at.at[0]} y={at.at[1]} n={index + 1} tone={item.tone} r={L.badgeR} />
                <Label
                  x={at.text[0]}
                  y={at.text[1]}
                  anchor={at.anchor}
                  size={L.small}
                  weight={item.tone === "idle" ? 400 : 600}
                  tone={item.tone}
                >
                  {item.text}
                </Label>
              </g>
            );
          })}

          {/* Timeline: bands for the trigger, the sustaining effect and the cut */}
          {bands.map((band, index) =>
            band ? (
              <rect
                key={index}
                x={Math.max(C.x, bucketX(index) - step / 2)}
                y={C.y}
                width={
                  Math.min(C.x + C.w, bucketX(index) + step / 2) -
                  Math.max(C.x, bucketX(index) - step / 2)
                }
                height={C.h}
                fill={toneColor(BAND_TONE[band])}
                opacity={0.13}
              />
            ) : null,
          )}
          {labels.map((label) => (
            <Label
              key={`${label.text}${label.x}`}
              x={label.x}
              y={C.labelY}
              anchor="start"
              size={L.small - 1}
              weight={600}
              tone={label.tone}
            >
              {label.text}
            </Label>
          ))}
          <Sparkline
            x={C.x}
            y={C.y}
            w={C.w}
            h={C.h}
            min={0}
            max={chartMax}
            length={CHART_BUCKETS}
            topLabel={narrow ? String(chartMax) : copy.perSecond(chartMax)}
            bottomLabel="0"
            labelSize={L.small - 2}
            series={[
              {
                values: buckets.map((bucket) => perSecond(bucket.succeeded)),
                tone: "on",
                weight: 2.2,
              },
              {
                values: buckets.map((bucket) => perSecond(bucket.users)),
                tone: "idle",
                weight: 1.2,
              },
              {
                values: buckets.map(
                  (bucket) => capacity * sim.factorAt("capacity", bucket.start + 1),
                ),
                tone: "idle",
                weight: 1.2,
                dashed: true,
              },
              { values: arrivalsSeries, tone: "block", weight: 1.6 },
            ]}
          />
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Legend
            items={[
              { label: copy.legendGoodput, tone: "on", shape: "line" },
              { label: copy.legendLoad, tone: "idle", shape: "line" },
              { label: copy.legendCapacity, tone: "idle", shape: "dashed" },
              { label: copy.legendArrivals, tone: "block", shape: "line" },
            ]}
          />
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
            {copy.modelSpec}
            <InfoTip text={copy.modelTip} />
          </span>
        </div>

        <div ref={controlsRef} className="mt-4 border-t border-slate-300/70 pt-4">
          <ControlColumns
            template={
              isFourColumns
                ? "minmax(0, 1.1fr) minmax(0, 0.9fr) minmax(0, 1.1fr) minmax(0, 1fr)"
                : "repeat(2, minmax(0, 1fr))"
            }
          >
            <ControlColumn title={copy.loadTitle} className={CHOICE_FIT}>
              <RangeControl
                label={copy.usersPerSecond}
                tip={copy.usersTip}
                value={load}
                min={100}
                max={300}
                step={20}
                format={copy.perSecond}
                onChange={(value) => {
                  setLoad(value);
                  operator.setLoad(sim, value);
                  rerender();
                }}
              />
              <ChoiceControl<Trigger["kind"]>
                label={copy.triggerKind}
                value={triggerKind}
                options={[
                  { value: "capacity", label: copy.triggers.capacity },
                  { value: "load", label: copy.triggers.load },
                ]}
                onChange={setTriggerKind}
              />
              <div>
                <ActionButton
                  tone="fail"
                  disabled={phase.kind === "trigger"}
                  onClick={() => {
                    const trigger = TRIGGERS[triggerKind];
                    sim.startTrigger(triggerKind, trigger.factor, trigger.durationMs);
                    rerender();
                  }}
                >
                  {copy.startTrigger}
                </ActionButton>
              </div>
            </ControlColumn>
            <ControlColumn title={copy.actionTitle} tip={copy.actionTip}>
              <div className="flex flex-wrap gap-2">
                <ActionButton
                  disabled={cutting}
                  onClick={() => {
                    operator.startCut(sim, CUT.loadPerSecond, CUT.durationMs);
                    rerender();
                  }}
                >
                  {copy.cutLoad(CUT.loadPerSecond, CUT.durationMs / 1000)}
                </ActionButton>
                <ActionButton
                  onClick={() => {
                    sim.restart();
                    rerender();
                  }}
                >
                  {copy.restartDb}
                </ActionButton>
              </div>
            </ControlColumn>
            <ControlColumn title={copy.retryTitle} className={CHOICE_FIT}>
              <ChoiceControl
                label={copy.retries}
                param={CONFIG_NAMES.numRetries}
                tip={copy.retriesTip}
                value={numRetries}
                options={[0, 1, 2].map((value) => ({ value, label: String(value) }))}
                onChange={(value) => {
                  setNumRetries(value);
                  sim.update({ numRetries: value });
                  rerender();
                }}
              />
              <SwitchControl
                label={copy.budget}
                spec={`${CONFIG_NAMES.retryBudget} budget_percent ${ENVOY_RETRY_BUDGET_DEFAULTS.budgetPercent}  min_retry_concurrency ${ENVOY_RETRY_BUDGET_DEFAULTS.minRetryConcurrency}`}
                tip={copy.budgetTip}
                checked={isBudget}
                onChange={(checked) => {
                  setIsBudget(checked);
                  sim.update({ retryBudget: checked ? ENVOY_RETRY_BUDGET_DEFAULTS : null });
                  rerender();
                }}
              />
            </ControlColumn>
            <ControlColumn title={copy.dbTitle}>
              <SwitchControl
                label={copy.codel}
                spec={`codel_target_delay ${SIM_CODEL.targetDelayMs}ms  codel_interval ${SIM_CODEL.intervalMs}ms`}
                tip={copy.codelTip}
                checked={isCodel}
                onChange={(checked) => {
                  setIsCodel(checked);
                  sim.update({ codel: checked ? SIM_CODEL : null });
                  rerender();
                }}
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
