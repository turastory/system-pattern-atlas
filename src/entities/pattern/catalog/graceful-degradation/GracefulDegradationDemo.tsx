import { useRef, useState } from "react";

import { COPY } from "@/entities/pattern/catalog/graceful-degradation/copy";
import {
  CONFIG_NAMES,
  PARTS,
  TICK_MS,
  type Degradation,
  type GracefulDegradationSimulation,
  type Part,
} from "@/entities/pattern/catalog/graceful-degradation/simulation";
import {
  failedPart,
  FaultPlan,
  faultTone,
  History,
  HISTORY_BUCKETS,
  liveParams,
  loadingShare,
  newRuns,
  pageBlocks,
  recentAnswerMs,
  RUNS,
  setKillSwitch,
  setPartSetting,
  statusTone,
  type Bucket,
  type FaultKind,
  type LivePart,
} from "@/entities/pattern/catalog/graceful-degradation/stage";
import { useLocale } from "@/shared/i18n/locale";
import { BandRow, BarStrip, Legend } from "@/shared/sim/charts";
import {
  Diagram,
  Glyph,
  Label,
  Lane,
  Node,
  Packet,
  StepBadge,
  ValueLabel,
} from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { PageFrame } from "@/shared/sim/page";
import {
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  InfoTip,
  RangeControl,
  SwitchControl,
} from "@/shared/sim/panel";
import { STATE, type Tone } from "@/shared/sim/palette";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** How long a call takes to cross its lane on the stage (drawing only). */
const HOP_MS = 120;
/** Both pages' loading bars share this scale: the all-essential run's timeout. */
const LOADING_SCALE_MS = 2000;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly mocks: Record<Degradation, Box>;
  readonly titleY: number;
  readonly nginx: Box;
  readonly deps: Record<Part, Box>;
  readonly request: Point[];
  readonly answer: Point[];
  /** Each call's full lane from nginx to the dependency. */
  readonly out: Record<Part, Point[]>;
  /** A cache hit stops here. */
  readonly toCache: Point[];
  readonly cache: Box;
  /** The recommendations lane is cut at the kill switch: before it and after it. */
  readonly recsBefore: Point[];
  readonly recsAfter: Point[];
  readonly breaker: { readonly x: number; readonly y: number; readonly rotate: number };
  readonly chip: Box;
  readonly chipLink: Point[];
  readonly copyAge: { readonly x: number; readonly y: number; readonly anchor: "middle" | "end" };
  readonly badges: Record<1 | 2 | 3 | 4, Point>;
  readonly depText: (part: Part) => {
    readonly x: number;
    readonly y: number;
    readonly anchor: "start" | "middle";
  };
  readonly small: number;
  readonly badgeR: number;
  readonly packetR: number;
}

const WIDE: Layout = {
  width: 1000,
  height: 316,
  wide: true,
  mocks: {
    off: { x: 12, y: 50, w: 150, h: 180 },
    on: { x: 186, y: 50, w: 150, h: 180 },
  },
  titleY: 30,
  nginx: { x: 440, y: 146, w: 96, h: 64 },
  deps: {
    product: { x: 800, y: 56, w: 128, h: 48 },
    reviews: { x: 800, y: 146, w: 128, h: 48 },
    recommendations: { x: 800, y: 236, w: 128, h: 48 },
  },
  request: [
    [336, 128],
    [392, 128],
  ],
  answer: [
    [392, 164],
    [336, 164],
  ],
  out: {
    product: [
      [488, 134],
      [540, 56],
      [736, 56],
    ],
    reviews: [
      [488, 146],
      [736, 146],
    ],
    recommendations: [
      [488, 158],
      [540, 236],
      [736, 236],
    ],
  },
  toCache: [
    [488, 146],
    [620, 146],
  ],
  cache: { x: 620, y: 146, w: 52, h: 38 },
  recsBefore: [
    [488, 158],
    [540, 236],
    [598, 236],
  ],
  recsAfter: [
    [642, 236],
    [736, 236],
  ],
  breaker: { x: 620, y: 236, rotate: 0 },
  chip: { x: 620, y: 282, w: 86, h: 20 },
  chipLink: [
    [620, 248],
    [620, 272],
  ],
  copyAge: { x: 620, y: 116, anchor: "middle" },
  badges: { 1: [364, 128], 2: [514, 146], 3: [690, 191], 4: [364, 164] },
  depText: (part) => ({ x: 876, y: WIDE_DEP_Y[part], anchor: "start" }),
  small: 11.5,
  badgeR: 9,
  packetR: 4,
};

const WIDE_DEP_Y: Record<Part, number> = { product: 56, reviews: 146, recommendations: 236 };

const NARROW_DEP_X: Record<Part, number> = { product: 62, reviews: 200, recommendations: 338 };

const NARROW: Layout = {
  width: 400,
  height: 498,
  wide: false,
  mocks: {
    off: { x: 6, y: 28, w: 182, h: 150 },
    on: { x: 212, y: 28, w: 182, h: 150 },
  },
  titleY: 14,
  nginx: { x: 303, y: 250, w: 84, h: 44 },
  deps: {
    product: { x: 62, y: 440, w: 112, h: 40 },
    reviews: { x: 200, y: 440, w: 112, h: 40 },
    recommendations: { x: 338, y: 440, w: 112, h: 40 },
  },
  request: [
    [294, 178],
    [294, 228],
  ],
  answer: [
    [312, 228],
    [312, 178],
  ],
  out: {
    product: [
      [293, 272],
      [62, 330],
      [62, 420],
    ],
    reviews: [
      [303, 272],
      [200, 330],
      [200, 420],
    ],
    recommendations: [
      [313, 272],
      [338, 330],
      [338, 420],
    ],
  },
  toCache: [
    [303, 272],
    [200, 330],
    [200, 372],
  ],
  cache: { x: 200, y: 372, w: 46, h: 32 },
  recsBefore: [
    [313, 272],
    [338, 330],
    [338, 350],
  ],
  recsAfter: [
    [338, 394],
    [338, 420],
  ],
  breaker: { x: 338, y: 372, rotate: 90 },
  chip: { x: 268, y: 404, w: 70, h: 16 },
  chipLink: [
    [303, 404],
    [334, 404],
  ],
  copyAge: { x: 172, y: 372, anchor: "end" },
  badges: { 1: [294, 203], 2: [303, 300], 3: [268, 372], 4: [312, 203] },
  depText: (part) => ({ x: NARROW_DEP_X[part], y: 470, anchor: "middle" }),
  small: 10,
  badgeR: 7,
  packetR: 3,
};

function newStage() {
  const params = liveParams();
  return { params, runs: newRuns(params), plan: new FaultPlan(), history: new History() };
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

export function GracefulDegradationDemo() {
  const copy = COPY[useLocale()];
  // The models, the live settings and the fault plan are mutable; `frame` re-renders after a change.
  const [stage] = useState(newStage);
  const [, setFrame] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const carry = useRef(0);
  const narrow = useStageWidth(diagramRef) < 640;
  const { params, runs, plan, history } = stage;
  const on = runs.on;
  const now = on.now;
  const rerender = () => setFrame((frame) => frame + 1);

  const faults = PARTS.filter((part) => plan.kinds[part] !== "ok");
  const status: StageStatus | null =
    faults.length === 0
      ? null
      : {
          text: faults
            .map(
              (part) => `${part} ${copy.faultStatus[plan.kinds[part] as Exclude<FaultKind, "ok">]}`,
            )
            .join(", "),
          tone: faults.some((part) => plan.kinds[part] === "error") ? "fail" : "block",
        };

  // The model steps in 10 ms ticks: carry the rest of short frames.
  useStageClock(
    (ms) => {
      carry.current += ms;
      while (carry.current >= TICK_MS) {
        carry.current -= TICK_MS;
        plan.update(runs.on.now);
        const fault = plan.fault;
        runs.off.advance(TICK_MS, fault);
        runs.on.advance(TICK_MS, fault);
        history.record(runs, plan);
      }
      rerender();
    },
    now,
    status,
  );

  const setPart = <K extends keyof LivePart>(part: Part, key: K, value: LivePart[K]) => {
    setPartSetting(params, part, key, value);
    rerender();
  };

  const L = narrow ? NARROW : WIDE;
  const buckets = history.buckets;
  const padded = <T,>(values: T[]): (T | null)[] => [
    ...Array<null>(Math.max(0, HISTORY_BUCKETS - values.length)).fill(null),
    ...values,
  ];
  const columns = (run: Degradation) =>
    padded(
      buckets.map((bucket: Bucket) => ({
        segments: [
          { value: bucket.pages[run].full, tone: "on" as const },
          { value: bucket.pages[run].degraded, tone: "block" as const },
          { value: bucket.pages[run].failed, tone: "fail" as const },
        ],
      })),
    );
  const band = padded(buckets.map((bucket) => (bucket.fault ? { tone: bucket.fault } : null)));
  const stripMax = Math.ceil((params.pagesPerSecond * 0.5 * 1.6) / 2) * 2;
  const killed = params.killSwitch.includes("recommendations");

  return (
    <section aria-label={copy.title} className="grid w-full gap-3 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[960px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          <Calls layout={L} sim={on} plan={plan} killed={killed} copyAt={history.reviewsCopyAt} />
          {RUNS.map((run) => (
            <PageView
              key={run}
              run={run}
              sim={runs[run]}
              layout={L}
              copyAt={history.reviewsCopyAt}
            />
          ))}
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <Legend
            items={[
              { label: copy.legendFull, tone: "on" },
              { label: copy.legendDegraded, tone: "block" },
              { label: copy.legendFailed, tone: "fail" },
            ]}
          />
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
            {copy.modelSpec}
            <InfoTip text={copy.modelTip} />
          </span>
        </div>
        <div className="mt-1.5 grid gap-x-8 gap-y-2 sm:grid-cols-2">
          {RUNS.map((run) => (
            <div key={run} className="grid gap-1" data-strip={run}>
              <span className="text-[12px] font-medium text-slate-500">
                {copy.stripTitle(copy.runs[run])}
              </span>
              <BarStrip
                title={copy.stripTitle(copy.runs[run])}
                columns={columns(run)}
                max={stripMax}
                height={narrow ? 30 : 34}
                gap={2}
              />
              <BandRow cells={band} title={copy.legendFault} gap={2} />
            </div>
          ))}
        </div>
        <div className="mt-3 border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.1fr)">
            <ControlColumn
              title={copy.faultTitle}
              tip={copy.faultTip}
              className="max-sm:order-first"
            >
              {PARTS.map((part) => (
                <ChoiceControl
                  key={part}
                  label={<span className="font-mono">{part}</span>}
                  value={plan.kinds[part]}
                  options={(["ok", "slow", "error"] as const).map((kind) => ({
                    value: kind,
                    label: copy.faultOptions[kind],
                  }))}
                  onChange={(kind) => {
                    plan.set(part, kind);
                    rerender();
                  }}
                />
              ))}
            </ControlColumn>
            <ControlColumn title={copy.reviewsTitle}>
              <RangeControl
                label={copy.cacheValid}
                param={CONFIG_NAMES.cacheValidMs}
                tip={copy.cacheValidTip}
                value={params.parts.reviews.cacheValidMs}
                min={0}
                max={3000}
                step={500}
                format={seconds}
                onChange={(value) => setPart("reviews", "cacheValidMs", value)}
              />
              <SwitchControl
                label={copy.useStale}
                spec={`${CONFIG_NAMES.useStale} error timeout`}
                tip={copy.useStaleTip}
                checked={params.parts.reviews.useStale}
                onChange={(checked) => setPart("reviews", "useStale", checked)}
              />
            </ControlColumn>
            <ControlColumn title={copy.recsTitle}>
              <RangeControl
                label={copy.timeout}
                param={CONFIG_NAMES.timeoutMs}
                tip={copy.timeoutTip}
                value={params.parts.recommendations.timeoutMs}
                min={100}
                max={1500}
                step={100}
                format={(value) => `${value}ms`}
                onChange={(value) => setPart("recommendations", "timeoutMs", value)}
              />
              <SwitchControl
                label={copy.staticFallback}
                spec={`${CONFIG_NAMES.staticFallback} = @recommendations_fallback`}
                tip={copy.staticFallbackTip}
                checked={params.parts.recommendations.staticFallback !== undefined}
                onChange={(checked) =>
                  setPart("recommendations", "staticFallback", checked ? "bestsellers" : undefined)
                }
              />
              <SwitchControl
                label={copy.killSwitch}
                spec={'killSwitch ["recommendations"]'}
                tip={copy.killSwitchTip}
                checked={killed}
                onChange={(checked) => {
                  setKillSwitch(params, checked);
                  rerender();
                }}
              />
            </ControlColumn>
          </ControlColumns>
        </div>
      </div>
    </section>
  );
}

/** One run's page as its user sees it, with the run's name and its answer time. */
function PageView({
  run,
  sim,
  layout: L,
  copyAt,
}: {
  readonly run: Degradation;
  readonly sim: GracefulDegradationSimulation;
  readonly layout: Layout;
  readonly copyAt: number | null;
}) {
  const copy = COPY[useLocale()];
  const box = L.mocks[run];
  const page = sim.recent.at(-1);
  const failed = failedPart(page);
  const answer = recentAnswerMs(sim);
  const tone: Tone = page ? statusTone(page.status) : "on";
  const answerTone: Tone = page?.status === "failed" ? "fail" : "on";
  const copyAge = copyAt === null ? null : sim.now - copyAt;
  return (
    <g data-run={run}>
      <Label x={box.x} y={L.titleY} anchor="start" size={L.wide ? 13 : 11.5} weight={650} tone="on">
        {copy.runs[run]}
        {L.wide ? (
          <tspan
            className="font-mono"
            fontSize={L.small - 1}
            fontWeight={500}
            fill="var(--color-stage-muted, #6b7079)"
          >
            {"  "}
            {copy.runSpec[run]}
          </tspan>
        ) : null}
      </Label>
      <PageFrame
        x={box.x}
        y={box.y}
        w={box.w}
        h={box.h}
        blocks={pageBlocks(page, copy.blocks, copyAge)}
        loading={loadingShare(sim, LOADING_SCALE_MS)}
        tagSize={L.wide ? 9.5 : 9}
        {...(failed ? { error: copy.failed(failed) } : {})}
      />
      {L.wide ? (
        <ValueLabel
          x={box.x}
          y={box.y + box.h + 42}
          size={26}
          captionSize={12}
          caption={copy.answer}
          anchor="start"
          value={copy.ms(answer)}
          tone={answerTone}
          sub={page ? copy.status[page.status] : undefined}
          subTone={tone === "on" ? undefined : tone}
        />
      ) : (
        <Label
          x={box.x + box.w}
          y={L.titleY}
          anchor="end"
          size={15}
          weight={650}
          tone={answerTone}
          mono
        >
          {copy.ms(answer)}
        </Label>
      )}
    </g>
  );
}

/** The degrading run's calls: nginx, the cache, the kill switch, the fallback and the three APIs. */
function Calls({
  layout: L,
  sim,
  plan,
  killed,
  copyAt,
}: {
  readonly layout: Layout;
  readonly sim: GracefulDegradationSimulation;
  readonly plan: FaultPlan;
  readonly killed: boolean;
  readonly copyAt: number | null;
}) {
  const copy = COPY[useLocale()];
  const { now, params } = sim;
  const latest = sim.recent.at(-1);
  const pageTone: Tone = latest ? statusTone(latest.status) : "on";
  const reviewsSource = latest?.sources.reviews;
  const recsSource = latest?.sources.recommendations;
  const staleNow = reviewsSource === "stale";
  const staticNow = recsSource === "static";
  const fallbackNow = latest?.status === "degraded";

  const open: Record<Part, number> = { product: 0, reviews: 0, recommendations: 0 };
  const packets: { key: string; points: Point[]; t: number }[] = [];
  for (const page of sim.inFlight) {
    const elapsed = now - page.startedAt;
    for (const part of PARTS) {
      const state = page.parts[part];
      if (state.phase !== "calling" || state.outcome === "skipped") continue;
      if (state.source === "cached") {
        packets.push({ key: `${page.id}${part}`, points: L.toCache, t: Math.min(1, elapsed / 60) });
        continue;
      }
      open[part] += 1;
      packets.push({
        key: `${page.id}${part}`,
        points: L.out[part],
        t: Math.min(0.97, elapsed / HOP_MS),
      });
    }
  }

  const laneTone = (part: Part): Tone => {
    const fault = faultTone(plan.kinds[part]);
    if (fault) return fault;
    return open[part] > 0 ? "on" : "idle";
  };
  const requestTone: Tone = sim.inFlight.length > 0 ? "on" : "idle";
  const chip = L.chip;
  const copyAge = copyAt === null ? null : `${((now - copyAt) / 1000).toFixed(1)}s`;

  return (
    <g data-calls="on">
      {/* Lanes */}
      <Lane points={L.request} tone={requestTone} weight={1.8} />
      <Lane points={L.answer} tone={pageTone} weight={1.8} />
      <Lane points={L.out.product} tone={laneTone("product")} />
      <Lane points={L.out.reviews} tone={laneTone("reviews")} />
      <Lane points={L.recsBefore} tone={laneTone("recommendations")} arrow={false} />
      <Lane
        points={L.recsAfter}
        tone={killed ? "idle" : laneTone("recommendations")}
        dashed={killed}
      />
      <Lane
        points={L.chipLink}
        tone={staticNow ? "block" : "idle"}
        weight={1.2}
        dashed
        arrow={false}
      />

      {/* Nodes */}
      <Node
        x={L.nginx.x}
        y={L.nginx.y}
        w={L.nginx.w}
        h={L.nginx.h}
        role="gate"
        label="nginx"
        fontSize={L.wide ? 14 : 12}
        glyphScale={L.wide ? 1 : 0.8}
        glyph="service"
        {...(pageTone === "fail" ? { tone: "fail" as const } : {})}
      />
      {PARTS.map((part) => {
        const box = L.deps[part];
        const fault = faultTone(plan.kinds[part]);
        return (
          <Node
            key={part}
            x={box.x}
            y={box.y}
            w={box.w}
            h={box.h}
            role="service"
            label={<tspan className="font-mono">{part}</tspan>}
            fontSize={L.wide ? 12 : 10}
            glyph="service"
            glyphScale={L.wide ? 0.75 : 0.6}
            {...(fault ? { tone: fault } : {})}
          />
        );
      })}
      <Node
        x={L.cache.x}
        y={L.cache.y}
        w={L.cache.w}
        h={L.cache.h}
        role="cache"
        glyph="cache"
        glyphScale={L.wide ? 0.9 : 0.75}
        radius={8}
        {...(staleNow ? { tone: "block" as const } : {})}
      />
      <Label
        x={L.copyAge.x}
        y={L.copyAge.y}
        anchor={L.copyAge.anchor}
        size={L.small}
        weight={600}
        tone={staleNow ? "block" : copyAge === null ? "idle" : "on"}
        mono
      >
        {copy.copyAge(copyAge)}
      </Label>
      <g transform={`rotate(${L.breaker.rotate} ${L.breaker.x} ${L.breaker.y})`}>
        <Glyph
          kind="breaker"
          x={L.breaker.x}
          y={L.breaker.y - 2 * 0.9}
          scale={0.9}
          state={killed ? "open" : "closed"}
          tone={killed ? "block" : "on"}
        />
      </g>
      <g data-fallback={staticNow ? "on" : undefined}>
        <rect
          x={chip.x - chip.w / 2}
          y={chip.y - chip.h / 2}
          width={chip.w}
          height={chip.h}
          rx={4}
          fill={staticNow ? STATE.block.soft : "var(--color-stage-node, #ffffff)"}
          stroke={staticNow ? STATE.block.strong : "var(--color-stage-wire, #b4b8bf)"}
          strokeDasharray={
            params.parts.recommendations.staticFallback === undefined ? "3 2" : undefined
          }
        />
        <Label
          x={chip.x}
          y={chip.y + 0.5}
          size={L.wide ? 11 : 9.5}
          weight={600}
          tone={staticNow ? "block" : "idle"}
          mono
        >
          bestsellers
        </Label>
      </g>
      {L.wide ? (
        <Label x={chip.x - chip.w / 2 - 6} y={chip.y} anchor="end" size={L.small - 1} mono>
          {CONFIG_NAMES.staticFallback}
        </Label>
      ) : null}

      {/* Criticality, timeout and open calls of each API */}
      {PARTS.map((part) => {
        const at = L.depText(part);
        const config = sim.configFor(part);
        const essential = config.criticality === "essential";
        const notCalled = part === "recommendations" && killed;
        const lines = [
          `${essential ? copy.essential : copy.optional}  ${config.timeoutMs >= 1000 ? seconds(config.timeoutMs) : `${config.timeoutMs}ms`}`,
          notCalled ? copy.killed : copy.openCalls(open[part]),
        ];
        const lineGap = L.wide ? 17 : 13;
        return (
          <g key={part}>
            {lines.map((line, index) => (
              <Label
                key={index}
                x={at.x}
                y={at.y + (L.wide ? -lineGap / 2 : 0) + index * lineGap}
                anchor={at.anchor}
                size={L.small}
                weight={index === 1 ? 600 : 400}
                tone={
                  index === 0
                    ? essential
                      ? "on"
                      : "idle"
                    : notCalled
                      ? "block"
                      : open[part] >= 5
                        ? "block"
                        : "idle"
                }
                mono
              >
                {line}
              </Label>
            ))}
          </g>
        );
      })}

      {/* Packets */}
      {packets.map((packet) => (
        <Packet key={packet.key} points={packet.points} t={packet.t} r={L.packetR} />
      ))}

      {/* Step badges over the packets */}
      {(
        [
          [1, requestTone, copy.steps.request, "above"],
          [2, sim.inFlight.length > 0 ? "on" : "idle", copy.steps.fanOut, "above"],
          [3, fallbackNow ? "block" : "idle", copy.steps.fallback, "below"],
          [4, latest ? pageTone : "idle", copy.steps.answer, "below"],
        ] as const
      ).map(([n, tone, label, labelAt]) => (
        <StepBadge
          key={n}
          x={L.badges[n][0]}
          y={L.badges[n][1]}
          n={n}
          r={L.badgeR}
          tone={tone}
          {...(L.wide ? { label, labelAt } : {})}
        />
      ))}
    </g>
  );
}
