import { useRef, useState } from "react";

import { COPY } from "@/entities/pattern/catalog/deadline-propagation/copy";
import {
  CONFIG_NAMES,
  DeadlineSimulation,
  HOPS,
  THUMBNAIL_SCENARIO,
  TICK_MS,
  type DeadlineHeader,
  type SimulationParams,
} from "@/entities/pattern/catalog/deadline-propagation/simulation";
import {
  axisTicks,
  clientRow,
  hopRow,
  hopView,
  packets,
  RECENT_MS,
  Tracer,
  type Trace,
} from "@/entities/pattern/catalog/deadline-propagation/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Legend } from "@/shared/sim/charts";
import {
  Cells,
  Diagram,
  Label,
  Lane,
  Node,
  Packet,
  StepBadge,
  TxLane,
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
import {
  ClockGlyph,
  Deadline,
  TimeAxis,
  TimeRow,
  timeRowEndExtent,
  type TimeScale,
} from "@/shared/sim/timeline";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** The thumbnail chain, with propagation on so the first run shows the header. */
const DEFAULT_PARAMS: SimulationParams = { ...THUMBNAIL_SCENARIO.base, propagate: true };
const SLOW_OPTIONS = [1, 3, 10] as const;
const BURST_MS = 3000;
const BURST_FACTOR = 10;

const formatMs = (ms: number) =>
  ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

type Anchor = "start" | "middle" | "end";

/** Positions for one diagram size. Index 0 is the client, 1 to 3 are A, B and C. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly nodes: readonly [Box, Box, Box, Box];
  readonly out: number;
  readonly back: number;
  readonly nodeFont: number;
  readonly glyphScale: number;
  readonly packetR: number;
  readonly caption: number;
  readonly badgeR: number;
  readonly badgeLabels: boolean;
  /** Header value under each forward lane; the wide layout names the header once. */
  readonly headerY: number;
  readonly headerName: boolean;
  readonly cells: { readonly y: number; readonly w: number; readonly h: number };
  readonly queueY: number;
  readonly counters: {
    readonly x: number;
    readonly y: number;
    readonly gap: number;
    readonly anchor: Anchor;
  };
  readonly wasted: { readonly at: Point; readonly size: number; readonly anchor: Anchor };
  readonly traceTitle: Point;
  readonly chip: { readonly x: number; readonly w: number; readonly font: number };
  readonly scaleX: number;
  readonly scaleW: number;
  readonly rowY: (index: number) => number;
  readonly rowH: number;
  readonly deadline: { readonly y1: number; readonly y2: number };
  readonly axisY: number;
  readonly endSize: number;
  readonly ticks: number;
}

const WIDE: Layout = {
  width: 1000,
  height: 326,
  nodes: [
    { x: 72, y: 96, w: 116, h: 64 },
    { x: 290, y: 96, w: 116, h: 64 },
    { x: 490, y: 96, w: 116, h: 64 },
    { x: 690, y: 96, w: 116, h: 64 },
  ],
  out: 84,
  back: 108,
  nodeFont: 14,
  glyphScale: 1,
  packetR: 5,
  caption: 13,
  badgeR: 11,
  badgeLabels: true,
  headerY: 126,
  headerName: true,
  cells: { y: 138, w: 80, h: 10 },
  queueY: 162,
  counters: { x: 72, y: 146, gap: 16, anchor: "middle" },
  wasted: { at: [990, 100], size: 40, anchor: "end" },
  traceTitle: [16, 200],
  chip: { x: 16, w: 64, font: 11 },
  scaleX: 100,
  scaleW: 800,
  rowY: (index) => 224 + index * 22,
  rowH: 9,
  deadline: { y1: 212, y2: 298 },
  axisY: 302,
  endSize: 12,
  ticks: 7,
};

const NARROW: Layout = {
  width: 400,
  height: 320,
  nodes: [
    { x: 40, y: 106, w: 66, h: 50 },
    { x: 145, y: 106, w: 66, h: 50 },
    { x: 250, y: 106, w: 66, h: 50 },
    { x: 355, y: 106, w: 66, h: 50 },
  ],
  out: 98,
  back: 114,
  nodeFont: 11,
  glyphScale: 0.7,
  packetR: 3.5,
  caption: 11,
  badgeR: 8,
  badgeLabels: false,
  headerY: 128,
  headerName: false,
  cells: { y: 139, w: 50, h: 8 },
  queueY: 158,
  counters: { x: 8, y: 22, gap: 14, anchor: "start" },
  wasted: { at: [392, 40], size: 26, anchor: "end" },
  traceTitle: [4, 194],
  chip: { x: 4, w: 40, font: 9 },
  scaleX: 52,
  scaleW: 290,
  rowY: (index) => 216 + index * 20,
  rowH: 7,
  deadline: { y1: 205, y2: 284 },
  axisY: 288,
  endSize: 9.5,
  ticks: 5,
};

const right = (box: Box) => box.x + box.w / 2;
const left = (box: Box) => box.x - box.w / 2;

function forwardLane(L: Layout, hop: number): Point[] {
  return [
    [right(L.nodes[hop]!) + 4, L.out],
    [left(L.nodes[hop + 1]!) - 6, L.out],
  ];
}

function backLane(L: Layout, hop: number): Point[] {
  return [
    [left(L.nodes[hop + 1]!) - 4, L.back],
    [right(L.nodes[hop]!) + 6, L.back],
  ];
}

function newRun(params: SimulationParams) {
  return { sim: new DeadlineSimulation(params), tracer: new Tracer() };
}

/** The header value a traced request arrived with at a hop, as printed under the lane. */
function headerText(trace: Trace | null, hop: number, header: DeadlineHeader) {
  const value = trace?.hops[hop]?.header;
  if (!value) return null;
  return header === "absolute" ? formatMs(Number(value)) : value;
}

export function DeadlinePropagationDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState(DEFAULT_PARAMS);
  const [slow, setSlow] = useState<number>(1);
  const [burstUntil, setBurstUntil] = useState<number | null>(null);
  // The model is mutable; `frame` re-renders after each change to it.
  const [run, setRun] = useState(() => newRun(DEFAULT_PARAMS));
  const [, setFrame] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;
  const { sim, tracer } = run;

  const bursting = burstUntil !== null && sim.now < burstUntil;
  const factor = bursting ? BURST_FACTOR : slow;
  const hops = HOPS.map((_, hop) => hopView(sim, hop));
  const c = hops[2]!;
  const status: StageStatus | null =
    factor > 1
      ? { text: copy.status.slow(factor), tone: "fail" }
      : c.wasting > 0
        ? { text: copy.status.wasting, tone: "fail" }
        : null;

  // The model moves in whole 10 ms ticks; frames are shorter, so carry the remainder. The
  // tracer looks after every tick so it sees each request at every hop.
  const carry = useRef(0);
  useStageClock(
    (ms) => {
      let left = carry.current + ms;
      while (left >= TICK_MS) {
        left -= TICK_MS;
        const slowFactor = burstUntil !== null && sim.now < burstUntil ? BURST_FACTOR : slow;
        sim.advance(TICK_MS, { slowFactor });
        tracer.observe(sim);
      }
      carry.current = left;
      setFrame((frame) => frame + 1);
    },
    sim.now,
    status,
  );

  /** Every setting here shapes each request from its start, so changing one restarts the run. */
  const restart = (change: Partial<SimulationParams>) => {
    const next = { ...params, ...change };
    setParams(next);
    setBurstUntil(null);
    carry.current = 0;
    setRun(newRun(next));
  };

  const L = narrow ? NARROW : WIDE;
  const { propagate, header, timeoutMs } = sim.params;
  const now = sim.now;
  const flowing = sim.calls.length > 0;
  const trace = tracer.featured(now);
  const scale: TimeScale = { x: L.scaleX, w: L.scaleW, maxMs: timeoutMs * 2 };
  const wastedTone: Tone = sim.wastedMs > 0 ? "fail" : "on";
  const recentDrop = now - tracer.lastDropAt < RECENT_MS;
  const recentStop = now - tracer.lastCancelAt < RECENT_MS;
  const sendTone: Tone = propagate && flowing ? "on" : "idle";
  const cBox = L.nodes[3];

  const rows = trace
    ? [
        { chip: copy.clientChip, role: "client" as const, row: clientRow(trace, now), hop: -1 },
        ...HOPS.map((name, hop) => ({
          chip: name,
          role: "service" as const,
          row: hopRow(trace, hop, now),
          hop,
        })),
      ]
    : [];

  return (
    <section aria-label={copy.title} className="grid w-full gap-3 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[960px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Lanes */}
          {HOPS.map((_, hop) => (
            <g key={hop}>
              <Lane points={forwardLane(L, hop)} tone={flowing ? "on" : "idle"} />
              <Lane points={backLane(L, hop)} tone={flowing ? "on" : "idle"} />
            </g>
          ))}

          {/* Nodes */}
          <Node
            {...L.nodes[0]}
            role="client"
            glyph="client"
            label={copy.client}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />
          {HOPS.map((name, hop) => {
            const box = L.nodes[hop + 1]!;
            const slowed = hop === 2 && factor > 1;
            return (
              <Node
                key={name}
                {...box}
                role="service"
                {...(propagate ? {} : { glyph: "service" as const })}
                label={copy.hop(name)}
                tone={slowed ? "fail" : undefined}
                fontSize={L.nodeFont}
                glyphScale={L.glyphScale}
              >
                {propagate ? (
                  <ClockGlyph
                    x={box.x}
                    y={box.y - L.nodeFont * 0.55}
                    scale={L.glyphScale * 0.9}
                    tone={(hop === 2 && recentStop) || recentDrop ? "block" : "on"}
                  />
                ) : null}
              </Node>
            );
          })}

          {/* Workers and queue under each hop */}
          {hops.map((view, hop) => {
            const box = L.nodes[hop + 1]!;
            return (
              <g key={hop}>
                <Cells
                  x={box.x - L.cells.w / 2}
                  y={L.cells.y}
                  w={L.cells.w}
                  h={L.cells.h}
                  slots={sim.params.hops[hop]!.workers}
                  tones={view.workers}
                />
                <Label
                  x={box.x}
                  y={L.queueY}
                  size={L.caption - 1}
                  weight={500}
                  tone={view.queued > 0 ? "on" : "idle"}
                  mono
                >
                  {copy.queued(view.queued)}
                </Label>
              </g>
            );
          })}

          {/* Packets */}
          {packets(sim).map((packet) => (
            <Packet
              key={`${packet.back ? "b" : "f"}${packet.key}`}
              points={packet.back ? backLane(L, packet.lane) : forwardLane(L, packet.lane)}
              t={packet.t}
              tone={packet.stale ? "fail" : "on"}
              r={L.packetR}
              {...(packet.stale ? { mark: "x" as const } : {})}
            />
          ))}

          {/* What the traced request carried on each leg */}
          {HOPS.map((_, hop) => {
            const text = headerText(trace, hop, header);
            const [from, to] = forwardLane(L, hop);
            const x = (from![0] + to![0]) / 2;
            if (!propagate) {
              return hop === 0 && L.headerName ? (
                <Label key={hop} x={x} y={L.headerY} size={L.caption - 1} weight={500}>
                  {copy.noHeader}
                </Label>
              ) : null;
            }
            return (
              <g key={hop}>
                {text ? (
                  <Label x={x} y={L.headerY} size={L.caption} weight={650} tone="probe" mono>
                    {text}
                  </Label>
                ) : null}
                {hop === 0 && L.headerName ? (
                  <Label x={x} y={L.headerY + L.caption + 4} size={L.caption - 2} mono>
                    {header === "absolute" ? "deadline" : "grpc-timeout"}
                  </Label>
                ) : null}
              </g>
            );
          })}

          {/* Steps, in order */}
          <StepBadge
            x={(forwardLane(L, 0)[0]![0] + forwardLane(L, 0)[1]![0]) / 2}
            y={L.out}
            n={1}
            r={L.badgeR}
            tone={sendTone}
            {...(L.badgeLabels ? { label: copy.steps.send } : {})}
          />
          <StepBadge
            x={(forwardLane(L, 1)[0]![0] + forwardLane(L, 1)[1]![0]) / 2}
            y={L.out}
            n={2}
            r={L.badgeR}
            tone={sendTone}
            {...(L.badgeLabels ? { label: copy.steps.forward } : {})}
          />
          <StepBadge
            x={left(cBox)}
            y={cBox.y - cBox.h / 2}
            n={3}
            r={L.badgeR}
            tone={recentDrop ? "block" : "idle"}
            {...(L.badgeLabels ? { label: copy.steps.drop } : {})}
          />
          <StepBadge
            x={right(cBox)}
            y={cBox.y - cBox.h / 2}
            n={4}
            r={L.badgeR}
            tone={recentStop ? "block" : "idle"}
            {...(L.badgeLabels ? { label: copy.steps.stop } : {})}
          />

          {/* Values next to what they measure */}
          <ValueLabel
            x={L.wasted.at[0]}
            y={L.wasted.at[1]}
            size={L.wasted.size}
            captionSize={L.caption}
            anchor={L.wasted.anchor}
            caption={copy.wasted}
            value={`${(sim.wastedMs / 1000).toFixed(1)}s`}
            sub={copy.wastedUnit}
            tone={wastedTone}
          />
          {[
            { text: copy.success(sim.client.success), tone: "on" as Tone },
            {
              text: copy.timedOut(sim.client.timedOut),
              tone: (sim.client.timedOut > 0 ? "fail" : "idle") as Tone,
            },
            {
              text: copy.late(sim.client.lateReplies),
              tone: (sim.client.lateReplies > 0 ? "fail" : "idle") as Tone,
            },
          ].map((line, index) => (
            <Label
              key={index}
              x={L.counters.x}
              y={L.counters.y + index * L.counters.gap}
              anchor={L.counters.anchor}
              size={L.caption - 1}
              weight={500}
              tone={line.tone}
              mono
            >
              {line.text}
            </Label>
          ))}

          {/* One traced request through the chain, on time since it was sent */}
          {trace ? (
            <Label
              x={L.traceTitle[0]}
              y={L.traceTitle[1]}
              anchor="start"
              size={L.caption - 1}
              weight={500}
            >
              {copy.traceTitle(trace.call.id)}
            </Label>
          ) : null}
          {rows.map(({ chip, role, row, hop }, index) => {
            const y = L.rowY(index);
            const h = hop >= 0 ? trace!.hops[hop]! : null;
            const client = hop < 0 ? clientRow(trace!, now) : null;
            const lastTo = row ? Math.max(...row.spans.map((span) => span.to)) : 0;
            const end =
              client?.result != null
                ? copy.outcome[client.result]
                : h?.outcome && h.outcome !== "done"
                  ? copy.outcome[h.outcome]
                  : lastTo > scale.maxMs
                    ? formatMs(lastTo)
                    : undefined;
            const endGap = row
              ? timeRowEndExtent({ scale, spans: row.spans, h: L.rowH, end, endSize: L.endSize })
              : null;
            const endTone: Tone =
              client?.result === "ok"
                ? "idle"
                : client?.result === "timeout"
                  ? "fail"
                  : h?.outcome && h.outcome !== "done"
                    ? "block"
                    : "fail";
            return (
              <g key={index}>
                <TxLane
                  x={L.chip.x}
                  y={y}
                  w={L.scaleX + L.scaleW - L.chip.x}
                  label={chip}
                  role={role}
                  chipWidth={L.chip.w}
                  fontSize={L.chip.font}
                  gaps={endGap ? [endGap] : []}
                />
                {row ? (
                  <TimeRow
                    scale={scale}
                    y={y}
                    h={L.rowH}
                    spans={row.spans}
                    marks={row.marks}
                    {...(end === undefined ? {} : { end })}
                    endTone={endTone}
                    endSize={L.endSize}
                  />
                ) : null}
              </g>
            );
          })}
          <Deadline
            scale={scale}
            at={timeoutMs}
            y1={L.deadline.y1}
            y2={L.deadline.y2}
            label={copy.clientTimeout(timeoutMs)}
            size={L.caption - 1}
          />
          <TimeAxis
            scale={scale}
            y={L.axisY}
            ticks={axisTicks(scale.maxMs, L.ticks)}
            size={L.caption - 2}
          />
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Legend
            items={[
              { label: copy.legendWork, tone: "on" },
              { label: copy.legendQueue, tone: "on", shape: "line" },
              { label: copy.legendWasted, tone: "fail" },
              { label: copy.legendDeadline, tone: "probe", shape: "dashed" },
              { label: copy.legendCut, tone: "block", shape: "line" },
            ]}
          />
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
            {copy.modelSpec(sim.params.requestsPerSecond)}
            <InfoTip text={copy.modelTip} />
          </span>
        </div>

        <div className="mt-3 border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0, 1fr) minmax(0, 2fr) minmax(0, 0.9fr)">
            <ControlColumn title={copy.serviceTitle} className="max-sm:order-first">
              <ChoiceControl<number>
                label={copy.slow}
                tip={copy.slowTip}
                value={slow}
                options={SLOW_OPTIONS.map((value) => ({ value, label: copy.slowName(value) }))}
                onChange={setSlow}
              />
              <div>
                <ActionButton
                  tone="fail"
                  disabled={bursting}
                  onClick={() => setBurstUntil(sim.now + BURST_MS)}
                >
                  {copy.burst}
                </ActionButton>
              </div>
            </ControlColumn>
            <ControlColumn title={copy.propagationTitle} restarts>
              <SwitchControl
                label={copy.propagate}
                spec={copy.propagateSpec}
                tip={copy.propagateTip}
                checked={params.propagate}
                onChange={(value) => restart({ propagate: value })}
              />
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
                <ChoiceControl<DeadlineHeader>
                  label={copy.header}
                  tip={copy.headerTip}
                  value={params.header}
                  options={(["grpc-timeout", "absolute"] as const).map((value) => ({
                    value,
                    label: copy.headerName[value],
                  }))}
                  onChange={(value) => restart({ header: value })}
                />
                <RangeControl
                  label={copy.reserve}
                  param={CONFIG_NAMES.reserveMs}
                  tip={copy.reserveTip}
                  value={params.reserveMs}
                  min={0}
                  max={100}
                  step={10}
                  format={(value) => `${value}ms`}
                  onChange={(value) => restart({ reserveMs: value })}
                />
                <RangeControl
                  label={copy.skew}
                  tip={copy.skewTip}
                  value={params.clockSkewMs}
                  min={-600}
                  max={600}
                  step={100}
                  format={(value) => `${value > 0 ? "+" : ""}${value}ms`}
                  onChange={(value) => restart({ clockSkewMs: value })}
                />
              </div>
            </ControlColumn>
            <ControlColumn title={copy.clientTitle} restarts>
              <RangeControl
                label={copy.timeout}
                param={CONFIG_NAMES.timeoutMs}
                tip={copy.timeoutTip}
                value={params.timeoutMs}
                min={200}
                max={1000}
                step={100}
                format={(value) => `${value}ms`}
                onChange={(value) => restart({ timeoutMs: value })}
              />
            </ControlColumn>
          </ControlColumns>
        </div>
      </div>
    </section>
  );
}
