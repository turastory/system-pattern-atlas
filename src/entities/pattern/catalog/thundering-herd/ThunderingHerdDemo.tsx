import { useMemo, useRef, useState } from "react";
import { Link } from "react-router";

import { findPatternBySlug } from "@/entities/pattern/catalog";
import { COPY } from "@/entities/pattern/catalog/thundering-herd/copy";
import { HostGrid } from "@/entities/pattern/catalog/thundering-herd/HostGrid";
import {
  CONFIG_NAMES,
  ELAPSE_MS,
  THUMBNAIL_SCENARIO,
  ThunderingHerdSimulation,
  TICK_MS,
  type SimulationParams,
} from "@/entities/pattern/catalog/thundering-herd/simulation";
import {
  arrivalBins,
  axisFor,
  BIN_MS,
  clockText,
  finalTotals,
  formatSeconds,
  gridShape,
  hostTone,
  lanePackets,
  packetRadius,
  peakSoFar,
  sameDelays,
  stepTones,
} from "@/entities/pattern/catalog/thundering-herd/stage";
import { patternPath } from "@/entities/pattern/model/pattern";
import { useLocale } from "@/shared/i18n/locale";
import { TimeBins } from "@/shared/sim/bins";
import { Legend } from "@/shared/sim/charts";
import {
  Cells,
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
import {
  ActionButton,
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  InfoTip,
  SwitchControl,
} from "@/shared/sim/panel";
import { FAINT, INK } from "@/shared/sim/palette";
import { TimeAxis, timeX, type TimeScale } from "@/shared/sim/timeline";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

const DELAYS = [0, 3, 6, 12, 30] as const;
const HOSTS = [60, 200] as const;
const CAPACITIES = [10, 20] as const;
const QUEUE_LIMITS = [10, 40] as const;
/** Extra room between a value and its caption, in diagram units. */
const CAPTION_GAP = 3;
const RELATED = ["jitter", "retry-storm", "cache-stampede"] as const;

/** The card's first run: 60 hosts, no spread, a service of 10 calls a second. */
const DEFAULT_PARAMS: SimulationParams = THUMBNAIL_SCENARIO.runs[0];

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface Anchored {
  readonly at: Point;
  readonly size: number;
  readonly caption: number;
  readonly anchor: "start" | "middle" | "end";
}

/** Positions for one diagram size. The calls go from the fleet to the service. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly clockGlyph: Point;
  readonly clockScale: number;
  readonly clock: { readonly at: Point; readonly size: number };
  /** Top-left box the host grid is centred in. */
  readonly grid: Box;
  readonly gridGap: number;
  readonly hostsLabel: { readonly at: Point; readonly size: number; readonly unitSize: number };
  readonly same: Anchored;
  readonly out: readonly Point[];
  readonly back: readonly Point[];
  readonly service: Box;
  readonly nodeFont: number;
  readonly glyphScale: number;
  readonly queueCells: Box;
  readonly queueLabel: { readonly at: Point; readonly size: number };
  readonly rejected: Anchored;
  readonly badges: readonly [Point, Point, Point, Point];
  readonly badgeR: number;
  readonly labelled: boolean;
  readonly packetR: readonly [number, number];
  readonly scale: Omit<TimeScale, "maxMs">;
  readonly top: number;
  readonly base: number;
  readonly peak: { readonly size: number; readonly caption: number; readonly room: number };
  readonly capacityLabel: { readonly size: number; readonly isNamed: boolean };
  readonly axisSize: number;
  readonly title: { readonly at: Point; readonly size: number };
}

/** The fleet at the left, the service at the right, the arrivals per second underneath. */
const WIDE: Layout = {
  width: 1000,
  height: 390,
  clockGlyph: [52, 28],
  clockScale: 0.8,
  clock: { at: [70, 29], size: 18 },
  grid: { x: 40, y: 50, w: 250, h: 118 },
  gridGap: 2.5,
  hostsLabel: { at: [154, 188], size: 13, unitSize: 11 },
  same: { at: [445, 186], size: 20, caption: 12, anchor: "middle" },
  out: [
    [300, 92],
    [600, 92],
  ],
  back: [
    [600, 126],
    [300, 126],
  ],
  service: { x: 690, y: 109, w: 150, h: 76 },
  nodeFont: 14,
  glyphScale: 0.9,
  queueCells: { x: 615, y: 160, w: 150, h: 9 },
  queueLabel: { at: [773, 165], size: 11 },
  rejected: { at: [905, 120], size: 36, caption: 13, anchor: "middle" },
  badges: [
    [186, 29],
    [360, 92],
    [598, 165],
    [826, 120],
  ],
  badgeR: 11,
  labelled: true,
  packetR: [3.5, 14],
  scale: { x: 130, w: 840 },
  top: 252,
  base: 340,
  peak: { size: 24, caption: 12, room: 70 },
  capacityLabel: { size: 11, isNamed: true },
  axisSize: 11,
  title: { at: [40, 378], size: 12 },
};

/** The fleet on top, the service under it, the arrivals per second at the bottom. */
const NARROW: Layout = {
  width: 400,
  height: 484,
  clockGlyph: [22, 30],
  clockScale: 0.7,
  clock: { at: [38, 31], size: 15 },
  grid: { x: 14, y: 50, w: 236, h: 100 },
  gridGap: 2,
  hostsLabel: { at: [104, 166], size: 11, unitSize: 9.5 },
  same: { at: [326, 108], size: 18, caption: 10, anchor: "middle" },
  out: [
    [112, 180],
    [112, 230],
  ],
  back: [
    [156, 230],
    [156, 180],
  ],
  service: { x: 134, y: 262, w: 150, h: 54 },
  nodeFont: 12,
  glyphScale: 0.7,
  queueCells: { x: 59, y: 298, w: 150, h: 7 },
  queueLabel: { at: [217, 302], size: 10 },
  rejected: { at: [330, 268], size: 28, caption: 11, anchor: "middle" },
  badges: [
    [128, 31],
    [112, 205],
    [44, 302],
    [330, 316],
  ],
  badgeR: 9,
  labelled: false,
  packetR: [3, 10],
  scale: { x: 56, w: 330 },
  top: 370,
  base: 436,
  peak: { size: 20, caption: 10, room: 56 },
  capacityLabel: { size: 10, isNamed: false },
  axisSize: 10,
  title: { at: [8, 472], size: 10.5 },
};

interface Run {
  readonly sim: ThunderingHerdSimulation;
  /** Which run of the hourly timer this is (the model's seed), from 1. */
  readonly hour: number;
  /** Each host's send time on the run before, after "next hour". */
  readonly previous: readonly number[] | null;
}

function newRun(params: SimulationParams, hour = 1, previous: readonly number[] | null = null) {
  return { sim: new ThunderingHerdSimulation(params, hour), hour, previous };
}

/**
 * A ValueLabel whose caption sits a little higher than the kit's: at phone width the kit's
 * spacing leaves the caption's box under 1 px from the value's.
 */
function Measure({
  caption,
  captionSize,
  ...value
}: Parameters<typeof ValueLabel>[0] & { readonly caption: string; readonly captionSize: number }) {
  const size = value.size ?? 36;
  return (
    <g>
      <Label
        x={value.x}
        y={value.y - size * 0.62 - captionSize * 0.7 - CAPTION_GAP}
        anchor={value.anchor ?? "middle"}
        size={captionSize}
      >
        {caption}
      </Label>
      <ValueLabel {...value} size={size} captionSize={captionSize} />
    </g>
  );
}

export function ThunderingHerdDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState(DEFAULT_PARAMS);
  // The model is mutable; `frame` re-renders after each change to it.
  const [run, setRun] = useState<Run>(() => newRun(DEFAULT_PARAMS));
  const { sim, hour, previous } = run;
  const [, setFrame] = useState(0);
  // The run is deterministic, so its end (for the scales) is known before it plays.
  const totals = useMemo(() => finalTotals(params, hour), [params, hour]);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const finished = sim.finished();
  const now = sim.totals();
  const status: StageStatus | null = finished
    ? now.rejected > 0
      ? { text: copy.status.failed(now.rejected), tone: "fail" }
      : { text: copy.status.done(formatSeconds(now.doneAt - ELAPSE_MS)), tone: "ok" }
    : now.rejected > 0
      ? { text: copy.status.herd, tone: "fail" }
      : null;

  // The model moves in whole 100 ms ticks; frames are shorter, so carry the remainder. Once
  // every host has its answer the run stays put.
  const carry = useRef(0);
  useStageClock(
    (ms) => {
      if (sim.finished()) return;
      carry.current += ms;
      while (carry.current >= TICK_MS - 1e-9 && !sim.finished()) {
        carry.current -= TICK_MS;
        sim.step();
      }
      setFrame((frame) => frame + 1);
    },
    sim.now,
    status,
  );

  /** Every setting shapes the run, so a change starts over from the first hour. */
  const restart = (change: Partial<SimulationParams>) => {
    const next = { ...params, ...change };
    setParams(next);
    carry.current = 0;
    setRun(newRun(next));
  };
  const nextHour = () => {
    carry.current = 0;
    setRun(
      newRun(
        params,
        hour + 1,
        sim.hosts.map((host) => host.sendAt),
      ),
    );
  };

  const L = narrow ? NARROW : WIDE;
  const axis = axisFor(params, totals);
  const scale: TimeScale = { ...L.scale, maxMs: axis.maxMs };
  const bins = arrivalBins(sim, axis.maxMs);
  const peak = peakSoFar(bins);
  const max = Math.max(totals.peakPerSecond, params.capacityPerSecond);
  const barH = L.base - L.top;
  const capacityY = L.base - (params.capacityPerSecond / max) * barH;
  const steps = stepTones(sim);
  const queued = sim.ticks.at(-1)?.queued ?? 0;
  const shape = gridShape(params.hosts, L.grid.w / L.grid.h);
  const stepLabels = [copy.steps.elapse, copy.steps.calls, copy.steps.queue, copy.steps.reject];
  const cursorX = timeX(scale, sim.now - ELAPSE_MS);
  const isSpread = params.randomizedDelaySec > 0;

  const peakX = peak === null ? 0 : timeX(scale, peak.bin * BIN_MS + BIN_MS / 2);
  const peakAnchor =
    peakX - L.peak.room < L.scale.x
      ? "start"
      : peakX + L.peak.room > L.scale.x + L.scale.w
        ? "end"
        : "middle";
  const binW = (L.scale.w * BIN_MS) / axis.maxMs;
  const peakTextX =
    peakAnchor === "start"
      ? Math.max(L.scale.x, peakX - binW / 2)
      : peakAnchor === "end"
        ? Math.min(L.scale.x + L.scale.w, peakX + binW / 2)
        : peakX;

  return (
    <section aria-label={copy.title} className="grid w-full gap-3 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1000px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Lanes and the calls on them */}
          <Lane points={L.out} tone={steps[1] === "idle" ? "idle" : steps[1]} weight={1.8} />
          <Lane points={L.back} tone={steps[3]} weight={1.8} />
          {lanePackets(sim).map((packet) => (
            <Packet
              key={packet.key}
              points={packet.lane === "out" ? L.out : L.back}
              t={packet.t}
              tone={packet.tone}
              r={packetRadius(packet.count, ...L.packetR)}
              {...(packet.mark ? { mark: packet.mark } : {})}
            />
          ))}

          {/* The clock every timer waits for, and the fleet */}
          <Glyph kind="clock" x={L.clockGlyph[0]} y={L.clockGlyph[1]} scale={L.clockScale} />
          <Label
            x={L.clock.at[0]}
            y={L.clock.at[1]}
            anchor="start"
            size={L.clock.size}
            weight={600}
            tone="on"
            mono
          >
            {clockText(hour, sim.now)}
          </Label>
          <HostGrid
            {...L.grid}
            {...shape}
            gap={params.hosts > 100 ? L.gridGap * 0.7 : L.gridGap}
            tones={sim.hosts.map(hostTone)}
          />
          <Label
            x={L.hostsLabel.at[0]}
            y={L.hostsLabel.at[1]}
            anchor="end"
            size={L.hostsLabel.size}
            weight={600}
            tone="on"
          >
            {copy.hosts(params.hosts)}
          </Label>
          <Label
            x={L.hostsLabel.at[0] + 8}
            y={L.hostsLabel.at[1]}
            anchor="start"
            size={L.hostsLabel.unitSize}
            mono
          >
            OnCalendar=hourly
          </Label>

          {/* The service and its queue */}
          <Node
            {...L.service}
            role="service"
            glyph="service"
            label={copy.service(params.capacityPerSecond)}
            tone={steps[3] === "fail" ? "fail" : undefined}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
            radius={narrow ? 9 : 12}
          />
          <Cells
            {...L.queueCells}
            slots={params.queueLimit}
            gap={params.queueLimit > 20 ? 1 : 2}
            tones={Array.from({ length: queued }, () =>
              queued >= params.queueLimit ? "block" : "on",
            )}
          />
          <Label
            x={L.queueLabel.at[0]}
            y={L.queueLabel.at[1]}
            anchor="start"
            size={L.queueLabel.size}
            weight={500}
            tone={queued >= params.queueLimit ? "block" : "idle"}
            mono
          >
            {copy.queue(queued, params.queueLimit)}
          </Label>

          {/* Steps over the lanes */}
          {L.badges.map((at, index) => (
            <StepBadge
              key={index}
              x={at[0]}
              y={at[1]}
              n={index + 1}
              r={L.badgeR}
              tone={steps[index] ?? "idle"}
              {...(L.labelled && index > 0
                ? {
                    label: stepLabels[index],
                    labelAt: index === 2 ? ("below" as const) : ("above" as const),
                  }
                : {})}
            />
          ))}
          {/* The first step sits on the top row, so its name goes beside it */}
          {L.labelled ? (
            <Label
              x={L.badges[0][0] + L.badgeR + 6}
              y={L.badges[0][1]}
              anchor="start"
              size={L.badgeR + 0.5}
              tone={(steps[0] ?? "idle") === "idle" ? "idle" : "on"}
            >
              {stepLabels[0]}
            </Label>
          ) : null}

          {/* Values next to what they measure */}
          <Measure
            x={L.rejected.at[0]}
            y={L.rejected.at[1]}
            size={L.rejected.size}
            captionSize={L.rejected.caption}
            anchor={L.rejected.anchor}
            caption={copy.rejected}
            value={now.rejected}
            tone={now.rejected > 0 ? "fail" : sim.elapsed ? "on" : "idle"}
          />
          {previous && isSpread ? (
            <Measure
              x={L.same.at[0]}
              y={L.same.at[1]}
              size={L.same.size}
              captionSize={L.same.caption}
              anchor={L.same.anchor}
              caption={copy.sameDelay}
              value={`${sameDelays(previous, sim.hosts)}/${params.hosts}`}
              tone="on"
            />
          ) : null}

          {/* Arrivals per second against the service's capacity */}
          <TimeBins
            scale={scale}
            binMs={BIN_MS}
            bins={bins}
            y={L.base}
            h={barH}
            max={max}
            gap={0.22}
          />
          <path
            d={`M${L.scale.x} ${capacityY}H${L.scale.x + L.scale.w}`}
            stroke={INK}
            strokeWidth={1.2}
            strokeDasharray="5 3"
            data-capacity={params.capacityPerSecond}
          />
          <Label
            x={L.scale.x - 8}
            y={capacityY}
            anchor="end"
            size={L.capacityLabel.size}
            weight={600}
            tone="on"
            mono
          >
            {L.capacityLabel.isNamed
              ? `${CONFIG_NAMES.capacityPerSecond} ${params.capacityPerSecond}`
              : `${params.capacityPerSecond}/s`}
          </Label>
          {peak !== null ? (
            <Measure
              x={peakTextX}
              y={L.top - L.peak.size * 0.66}
              size={L.peak.size}
              captionSize={L.peak.caption}
              anchor={peakAnchor}
              caption={copy.peak}
              value={peak.count}
              tone={peak.count > params.capacityPerSecond ? "block" : "on"}
            />
          ) : null}
          {sim.elapsed && !finished ? (
            <path d={`M${cursorX} ${L.top}V${L.base}`} stroke={FAINT} strokeWidth={1} data-cursor />
          ) : null}
          <TimeAxis
            scale={scale}
            y={L.base + 2}
            ticks={axis.ticks}
            format={(ms) => `${ms / 1000}s`}
            size={L.axisSize}
          />
          <Label x={L.title.at[0]} y={L.title.at[1]} anchor="start" size={L.title.size}>
            {copy.binsTitle}
          </Label>
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Legend
            items={[
              { label: copy.legendAccepted, tone: "on" },
              { label: copy.legendRejected, tone: "fail" },
            ]}
          />
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
            {copy.modelSpec}
            <InfoTip text={copy.modelTip} />
          </span>
        </div>

        <div className="mt-4 border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0, 1.15fr) minmax(0, 1fr)">
            <ControlColumn title={copy.timerTitle} tip={copy.timerTip} restarts>
              <ChoiceControl<number>
                label={copy.delay}
                param={CONFIG_NAMES.randomizedDelaySec}
                tip={copy.delayTip}
                value={params.randomizedDelaySec}
                options={DELAYS.map((value) => ({
                  value,
                  label: value === 0 ? `0 ${copy.off}` : `${value}s`,
                }))}
                onChange={(value) => restart({ randomizedDelaySec: value })}
              />
              <SwitchControl
                label={copy.fixed}
                spec={copy.fixedSpec}
                tip={copy.fixedTip}
                checked={params.fixedRandomDelay}
                onChange={(checked) => restart({ fixedRandomDelay: checked })}
              />
              <span className="flex items-center gap-1.5">
                <ActionButton onClick={nextHour}>{copy.nextHour}</ActionButton>
                <InfoTip text={copy.nextHourTip} />
              </span>
            </ControlColumn>
            <ControlColumn title={copy.fleetTitle} tip={copy.fleetTip} restarts>
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
                <ChoiceControl<number>
                  label={copy.hostsLabel}
                  param={CONFIG_NAMES.hosts}
                  value={params.hosts}
                  options={HOSTS.map((value) => ({ value, label: String(value) }))}
                  onChange={(value) => restart({ hosts: value })}
                />
                <ChoiceControl<number>
                  label={copy.capacityLabel}
                  param={CONFIG_NAMES.capacityPerSecond}
                  value={params.capacityPerSecond}
                  options={CAPACITIES.map((value) => ({ value, label: copy.perSecond(value) }))}
                  onChange={(value) => restart({ capacityPerSecond: value })}
                />
                <ChoiceControl<number>
                  label={copy.queueLabel}
                  param={CONFIG_NAMES.queueLimit}
                  value={params.queueLimit}
                  options={QUEUE_LIMITS.map((value) => ({ value, label: String(value) }))}
                  onChange={(value) => restart({ queueLimit: value })}
                />
              </div>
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
