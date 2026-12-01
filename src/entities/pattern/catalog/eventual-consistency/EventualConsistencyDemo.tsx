import { useMemo, useRef, useState } from "react";

import { COPY, type StageCopy } from "@/entities/pattern/catalog/eventual-consistency/copy";
import {
  CLIENTS,
  CONFIG_NAMES,
  CONSISTENCY_LEVELS,
  DEFAULT_PARAMS,
  READ_REPAIRS,
  REPLICAS,
  REPLICATION_DELAYS_MS,
  REPLICATION_FACTOR,
  run,
  stateAt,
  type ClientName,
  type Params,
  type ReplicaName,
  type Trace,
} from "@/entities/pattern/catalog/eventual-consistency/simulation";
import {
  ackedSteps,
  anomaliesUntil,
  clientReads,
  laneTones,
  messagesAt,
  newestStarted,
  plotX,
  plotY,
  PLOT_MS,
  READ_TONE,
  readKind,
  readSteps,
  repairedRecently,
  versionOf,
  VERSIONS,
  writerView,
  type PlotRow,
} from "@/entities/pattern/catalog/eventual-consistency/stage";
import { useLocale } from "@/shared/i18n/locale";
import {
  blockFor,
  type ConsistencyLevel,
  type ReadRepair,
} from "@/snippets/eventual-consistency/eventualConsistency";
import { Legend } from "@/shared/sim/charts";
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
import { pathD, type Point } from "@/shared/sim/geometry";
import { ChoiceControl, ControlColumn, ControlColumns } from "@/shared/sim/panel";
import { FAINT, GRID, INK, toneColor, type Tone } from "@/shared/sim/palette";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** Time the stage keeps showing the end of a run before the clock stops. */
const END_PAUSE_MS = 800;

const seconds = (ms: number) => (ms / 1000).toFixed(1);

type Reader = "A" | "B";
const READERS: readonly Reader[] = ["A", "B"];

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface Spot {
  readonly x: number;
  readonly y: number;
  readonly anchor: "start" | "middle" | "end";
  readonly size: number;
}

/** Positions for one diagram size. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly text: number;
  readonly badgeR: number;
  readonly packetR: number;
  readonly writer: Box;
  readonly replicas: Record<ReplicaName, Box>;
  readonly readers: Record<Reader, Box>;
  /** Inside a replica or reader box: glyph and name offsets from the box centre, value inset from its right edge. */
  readonly inner: {
    readonly glyph: number;
    readonly glyphScale: number;
    readonly name: number;
    readonly value: number;
    readonly valueSize: number;
  };
  /** Writer to the fan-out point; the write lanes start there, so messages pass no badge. */
  readonly trunk: readonly Point[];
  readonly writeLanes: Record<ReplicaName, readonly Point[]>;
  readonly readLanes: Record<Reader, Record<ReplicaName, readonly Point[]>>;
  readonly writeStep: { readonly badge: Point; readonly label: Point };
  readonly ackStep: Point;
  readonly acked: Spot;
  readonly readSteps: Record<Reader, Point>;
  readonly readLabel: Point;
  readonly repairStep: { readonly badge: Point; readonly label: Point };
  readonly overlap: Spot;
  readonly stale: Spot;
  /** Plot rows, one per client, and the plot's labels. */
  readonly plot: {
    readonly x: number;
    readonly w: number;
    readonly rowTop: Record<ClientName, number>;
    readonly rowH: number;
    readonly rowLabelX: number;
    readonly levelX: number;
    readonly axisY: number;
    readonly convergedY: number;
    readonly small: number;
  };
}

/** Writer at the left, the three replicas in the middle, the readers at the right, plot below. */
function wideLayout(): Layout {
  const replicaX = 470;
  const replicaY: Record<ReplicaName, number> = { r1: 45, r2: 115, r3: 185 };
  const readerY: Record<Reader, number> = { A: 60, B: 150 };
  const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });
  const replicas = {
    r1: box(replicaX, replicaY.r1, 150, 50),
    r2: box(replicaX, replicaY.r2, 150, 50),
    r3: box(replicaX, replicaY.r3, 150, 50),
  };
  const readers = { A: box(860, readerY.A, 150, 50), B: box(860, readerY.B, 150, 50) };
  const trunk: Point = [200, 115];
  const writeLane = (name: ReplicaName): Point[] => [trunk, [replicaX - 75, replicaY[name]]];
  const readLane = (reader: Reader, name: ReplicaName): Point[] => [
    [replicaX + 75, replicaY[name]],
    [600, replicaY[name]],
    [740, readerY[reader]],
    [785, readerY[reader]],
  ];
  return {
    width: 1000,
    height: 450,
    text: 13,
    badgeR: 12,
    packetR: 6,
    writer: box(95, 115, 120, 62),
    trunk: [[155, 115], trunk],
    replicas,
    readers,
    inner: { glyph: -52, glyphScale: 0.85, name: -34, value: 12, valueSize: 22 },
    writeLanes: { r1: writeLane("r1"), r2: writeLane("r2"), r3: writeLane("r3") },
    readLanes: {
      A: { r1: readLane("A", "r1"), r2: readLane("A", "r2"), r3: readLane("A", "r3") },
      B: { r1: readLane("B", "r1"), r2: readLane("B", "r2"), r3: readLane("B", "r3") },
    },
    writeStep: { badge: [177, 115], label: [177, 91] },
    ackStep: [40, 200],
    acked: { x: 58, y: 200, anchor: "start", size: 22 },
    readSteps: { A: [762, readerY.A], B: [762, readerY.B] },
    readLabel: [762, 36],
    repairStep: { badge: [600, 15], label: [618, 15] },
    overlap: { x: replicaX, y: 254, anchor: "middle", size: 28 },
    stale: { x: 860, y: 230, anchor: "middle", size: 28 },
    plot: {
      x: 150,
      w: 830,
      rowTop: { writer: 294, A: 340, B: 386 },
      rowH: 40,
      rowLabelX: 20,
      levelX: 140,
      axisY: 440,
      convergedY: 283,
      small: 11,
    },
  };
}

/** Writer at the top, the replicas in a row, the readers under them, plot below. */
function narrowLayout(): Layout {
  const replicaX: Record<ReplicaName, number> = { r1: 70, r2: 200, r3: 330 };
  const readerX: Record<Reader, number> = { A: 110, B: 290 };
  const replicaY = 150;
  const readerY = 270;
  const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });
  const writeLane = (name: ReplicaName): Point[] => [
    [110, 92],
    [replicaX[name], replicaY - 23],
  ];
  const readLane = (reader: Reader, name: ReplicaName): Point[] => [
    [replicaX[name], replicaY + 23],
    [replicaX[name], 190],
    [readerX[reader], 222],
    [readerX[reader], readerY - 23],
  ];
  return {
    width: 400,
    height: 552,
    text: 12,
    badgeR: 10,
    packetR: 5,
    writer: box(110, 40, 140, 52),
    trunk: [
      [110, 66],
      [110, 92],
    ],
    replicas: {
      r1: box(replicaX.r1, replicaY, 112, 46),
      r2: box(replicaX.r2, replicaY, 112, 46),
      r3: box(replicaX.r3, replicaY, 112, 46),
    },
    readers: { A: box(readerX.A, readerY, 150, 46), B: box(readerX.B, readerY, 150, 46) },
    inner: { glyph: -38, glyphScale: 0.7, name: -24, value: 9, valueSize: 18 },
    writeLanes: { r1: writeLane("r1"), r2: writeLane("r2"), r3: writeLane("r3") },
    readLanes: {
      A: { r1: readLane("A", "r1"), r2: readLane("A", "r2"), r3: readLane("A", "r3") },
      B: { r1: readLane("B", "r1"), r2: readLane("B", "r2"), r3: readLane("B", "r3") },
    },
    writeStep: { badge: [110, 78], label: [94, 78] },
    ackStep: [214, 40],
    acked: { x: 230, y: 44, anchor: "start", size: 18 },
    readSteps: { A: [readerX.A, 235], B: [readerX.B, 235] },
    readLabel: [readerX.A - 16, 235],
    repairStep: { badge: [300, 92], label: [314, 92] },
    overlap: { x: 110, y: 348, anchor: "middle", size: 24 },
    stale: { x: 290, y: 348, anchor: "middle", size: 24 },
    plot: {
      x: 80,
      w: 308,
      rowTop: { writer: 404, A: 446, B: 488 },
      rowH: 36,
      rowLabelX: 4,
      levelX: 72,
      axisY: 538,
      convergedY: 394,
      small: 10,
    },
  };
}

const TONE_RANK: Record<Tone, number> = { idle: 0, on: 1, probe: 2, block: 3, fail: 4 };
const strongest = (tones: readonly Tone[]): Tone =>
  tones.reduce<Tone>((best, tone) => (TONE_RANK[tone] > TONE_RANK[best] ? tone : best), "idle");

const LEVEL_LABEL: Record<ConsistencyLevel, string> = { ONE: "ONE", QUORUM: "QUORUM", ALL: "ALL" };

export function EventualConsistencyDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState<Params>(DEFAULT_PARAMS);
  const [now, setNow] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const trace = useMemo(() => run(params), [params]);
  const endAt = trace.endsAt + END_PAUSE_MS;
  const { state } = stateAt(trace, now);

  const status: StageStatus | null =
    state.phase === "replicating"
      ? { text: copy.phases.replicating, tone: "probe" }
      : state.phase === "converged"
        ? { text: copy.phases.converged, tone: "ok" }
        : null;

  // The trace is computed up front and read at any time, so the clock moves continuously.
  useStageClock((ms) => setNow((current) => Math.min(current + ms, endAt)), now, status);

  const restart = (change: Partial<Params>) => {
    setParams((current) => ({ ...current, ...change }));
    setNow(0);
  };

  const L = narrow ? narrowLayout() : wideLayout();
  const tones = laneTones(trace, now);
  const messages = messagesAt(trace, now);
  const repaired = repairedRecently(trace, now);
  const writer = writerView(trace, now);
  const newest = newestStarted(trace, now);
  const counts = anomaliesUntil(trace, now);
  const r = blockFor(params.readConsistency, REPLICATION_FACTOR);
  const w = blockFor(params.writeConsistency, REPLICATION_FACTOR);
  const writerRead = state.lastRead.writer;
  const writeLit = messages.length > 0;
  const readLit = READERS.some((reader) =>
    REPLICAS.some((name) => tones.read[reader][name] !== "idle"),
  );

  const writerSub = writer.pending
    ? { text: copy.applied(writer.pending.applied, w), tone: "idle" as Tone }
    : writerRead && writer.acked && writerRead.at >= writer.acked.ackAt
      ? { text: copy.readValue(writerRead.value), tone: READ_TONE[readKind(writerRead)] }
      : null;

  return (
    <section aria-label={copy.title} className="grid w-full gap-4 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1000px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Wires: writer to every replica, every replica to each reader */}
          <Lane
            points={L.trunk}
            tone={strongest(REPLICAS.map((name) => tones.write[name]))}
            arrow={false}
          />
          {REPLICAS.map((name) => (
            <Lane key={`w-${name}`} points={L.writeLanes[name]} tone={tones.write[name]} />
          ))}
          {READERS.flatMap((reader) =>
            REPLICAS.map((name) => {
              const tone = tones.read[reader][name];
              return (
                <Lane
                  key={`r-${reader}-${name}`}
                  points={L.readLanes[reader][name]}
                  tone={tone}
                  weight={tone === "idle" ? 1 : 1.8}
                />
              );
            }),
          )}

          {/* The writer */}
          <Node
            x={L.writer.x}
            y={L.writer.y}
            w={L.writer.w}
            h={L.writer.h}
            role="client"
            glyph="client"
            label={copy.clients.writer}
            fontSize={L.text}
            glyphScale={narrow ? 0.75 : 0.9}
          />

          {/* Replicas: name and the value each one holds */}
          {REPLICAS.map((name) => {
            const b = L.replicas[name];
            const cell = state.replicas[name];
            const current = cell.timestamp === newest;
            return (
              <g key={name} data-replica={name} data-value={cell.value}>
                <Node
                  x={b.x}
                  y={b.y}
                  w={b.w}
                  h={b.h}
                  role="store"
                  radius={10}
                  tone={repaired.has(name) ? "probe" : undefined}
                >
                  <Glyph
                    kind="database"
                    x={b.x + L.inner.glyph}
                    y={b.y}
                    scale={L.inner.glyphScale}
                  />
                  <Label x={b.x + L.inner.name} y={b.y} anchor="start" size={L.text} mono>
                    {name}
                  </Label>
                  <Label
                    x={b.x + b.w / 2 - L.inner.value}
                    y={b.y}
                    anchor="end"
                    size={L.inner.valueSize}
                    weight={650}
                    tone={current ? "on" : "idle"}
                    mono
                  >
                    {cell.value}
                  </Label>
                </Node>
              </g>
            );
          })}

          {/* Readers: the value of their last read */}
          {READERS.map((reader) => {
            const b = L.readers[reader];
            const last = state.lastRead[reader];
            return (
              <g key={reader} data-reader={reader} data-kind={last ? readKind(last) : "none"}>
                <Node x={b.x} y={b.y} w={b.w} h={b.h} role="client" radius={10}>
                  <Glyph kind="client" x={b.x + L.inner.glyph} y={b.y} scale={L.inner.glyphScale} />
                  <Label x={b.x + L.inner.name} y={b.y} anchor="start" size={L.text} tone="on">
                    {copy.clients[reader]}
                  </Label>
                  <Label
                    x={b.x + b.w / 2 - L.inner.value}
                    y={b.y}
                    anchor="end"
                    size={L.inner.valueSize}
                    weight={650}
                    tone={last ? READ_TONE[readKind(last)] : "idle"}
                    mono
                  >
                    {last ? last.value : "-"}
                  </Label>
                </Node>
              </g>
            );
          })}

          {/* Replication messages in flight */}
          {messages.map((message) => (
            <Packet
              key={message.id}
              points={L.writeLanes[message.to]}
              t={message.t}
              r={L.packetR}
            />
          ))}

          {/* Numbered steps */}
          <StepBadge
            x={L.writeStep.badge[0]}
            y={L.writeStep.badge[1]}
            n={1}
            tone={writeLit ? "on" : "idle"}
            r={L.badgeR}
          />
          <Label
            x={L.writeStep.label[0]}
            y={L.writeStep.label[1]}
            anchor={narrow ? "end" : "middle"}
            size={L.text}
            weight={writeLit ? 600 : 500}
            tone={writeLit ? "on" : "idle"}
          >
            {copy.write}
          </Label>
          <StepBadge
            x={L.ackStep[0]}
            y={L.ackStep[1]}
            n={2}
            tone={writer.ackLit ? "on" : "idle"}
            r={L.badgeR}
          />
          {READERS.map((reader) => (
            <StepBadge
              key={reader}
              x={L.readSteps[reader][0]}
              y={L.readSteps[reader][1]}
              n={3}
              tone={REPLICAS.some((name) => tones.read[reader][name] !== "idle") ? "on" : "idle"}
              r={L.badgeR}
            />
          ))}
          <Label
            x={L.readLabel[0]}
            y={L.readLabel[1]}
            anchor={narrow ? "end" : "middle"}
            size={L.text}
            weight={readLit ? 600 : 500}
            tone={readLit ? "on" : "idle"}
          >
            {copy.read}
          </Label>
          <StepBadge
            x={L.repairStep.badge[0]}
            y={L.repairStep.badge[1]}
            n={4}
            tone={repaired.size > 0 ? "probe" : "idle"}
            r={L.badgeR}
          />
          <Label
            x={L.repairStep.label[0]}
            y={L.repairStep.label[1]}
            anchor="start"
            size={L.text}
            weight={repaired.size > 0 ? 600 : 500}
            tone={repaired.size > 0 ? "probe" : "idle"}
          >
            {copy.repair}
          </Label>

          {/* Values */}
          <g data-acked={writer.acked?.value ?? "none"}>
            <ValueLabel
              x={L.acked.x}
              y={L.acked.y}
              size={L.acked.size}
              captionSize={L.text}
              anchor={L.acked.anchor}
              caption={copy.acked}
              value={writer.acked?.value ?? "-"}
              tone={writer.acked ? "on" : "idle"}
              sub={writerSub?.text}
              subTone={writerSub?.tone === "idle" ? undefined : writerSub?.tone}
            />
          </g>
          <g data-overlap={trace.overlapping}>
            <title>{copy.overlapTip}</title>
            <ValueLabel
              x={L.overlap.x}
              y={L.overlap.y}
              size={L.overlap.size}
              captionSize={L.text}
              anchor={L.overlap.anchor}
              caption={copy.overlap}
              value={`${r} + ${w} ${trace.overlapping ? ">" : "≤"} ${REPLICATION_FACTOR}`}
              tone={trace.overlapping ? "on" : "block"}
            />
          </g>
          <g data-stale={counts.stale} data-back={counts.back}>
            <title>{copy.staleTip}</title>
            <ValueLabel
              x={L.stale.x}
              y={L.stale.y}
              size={L.stale.size}
              captionSize={L.text}
              anchor={L.stale.anchor}
              caption={copy.stale}
              value={counts.stale}
              tone={counts.stale > 0 ? "block" : "on"}
              sub={copy.back(counts.back)}
              subTone={counts.back > 0 ? "fail" : undefined}
            />
          </g>

          <VersionPlot L={L} copy={copy} trace={trace} now={now} />
        </Diagram>
        <div className="mt-2 flex justify-end px-1">
          <Legend
            items={[
              { label: copy.ackedLine, tone: "on", shape: "dashed" },
              { label: copy.kinds.fresh, tone: "on", shape: "dot" },
              { label: copy.kinds.stale, tone: "block", shape: "dot" },
              { label: copy.kinds.back, tone: "fail", shape: "dot" },
            ]}
          />
        </div>
      </div>

      <div className="border-t border-slate-300/70 px-2 pt-4 sm:px-4">
        <ControlColumns template="repeat(4, minmax(0, 1fr))">
          <ControlColumn title={copy.writerTitle} tip={copy.writerTip} restarts>
            <LevelControl
              label={copy.writeLevel}
              value={params.writeConsistency}
              onChange={(writeConsistency) => restart({ writeConsistency })}
            />
          </ControlColumn>
          <ControlColumn title={copy.readersTitle} tip={copy.readersTip} restarts>
            <LevelControl
              label={copy.readLevel}
              value={params.readConsistency}
              onChange={(readConsistency) => restart({ readConsistency })}
            />
          </ControlColumn>
          <ControlColumn title={copy.replicasTitle} tip={copy.replicasTip} restarts>
            <span className="-mt-1.5 font-mono text-[11px] text-slate-400" translate="no">
              {CONFIG_NAMES.replicationFactor} = {REPLICATION_FACTOR}
            </span>
            <ChoiceControl<number>
              label={copy.delay}
              value={params.replicationDelayMs}
              options={REPLICATION_DELAYS_MS.map((value) => ({
                value,
                label: <span className="font-mono">{seconds(value)}s</span>,
              }))}
              onChange={(replicationDelayMs) => restart({ replicationDelayMs })}
            />
          </ControlColumn>
          <ControlColumn title={copy.tableTitle} tip={copy.readRepairTip} restarts>
            <ChoiceControl<ReadRepair>
              label={copy.readRepair}
              param={CONFIG_NAMES.readRepair}
              value={params.readRepair}
              options={READ_REPAIRS.map((value) => ({
                value,
                label: <span className="font-mono">{value}</span>,
              }))}
              onChange={(readRepair) => restart({ readRepair })}
            />
          </ControlColumn>
        </ControlColumns>
      </div>
    </section>
  );
}

function LevelControl({
  label,
  param = CONFIG_NAMES.consistency,
  value,
  onChange,
}: {
  readonly label: string;
  readonly param?: string;
  readonly value: ConsistencyLevel;
  readonly onChange: (value: ConsistencyLevel) => void;
}) {
  return (
    <ChoiceControl<ConsistencyLevel>
      label={label}
      param={param}
      value={value}
      options={CONSISTENCY_LEVELS.map((level) => ({
        value: level,
        label: (
          <span className="font-mono">
            {LEVEL_LABEL[level]}
            <span className="ml-1 text-slate-400">{blockFor(level, REPLICATION_FACTOR)}</span>
          </span>
        ),
      }))}
      onChange={onChange}
    />
  );
}

/**
 * One row per client: the version each read returned (a staircase with a dot per read, in the
 * read's tone) over the newest acknowledged write (dashed). A read under the dashed line is stale;
 * a staircase that steps down went back.
 */
function VersionPlot({
  L,
  copy,
  trace,
  now,
}: {
  readonly L: Layout;
  readonly copy: StageCopy;
  readonly trace: Trace;
  readonly now: number;
}) {
  const P = L.plot;
  const shown = Math.min(now, trace.endsAt, PLOT_MS);
  const rows = CLIENTS.map((client) => {
    const top = P.rowTop[client];
    const row: PlotRow = {
      x: P.x,
      w: P.w,
      base: top + P.rowH - 6,
      step: (P.rowH - 12) / (VERSIONS - 1),
      spanMs: PLOT_MS,
    };
    return { client, top, row };
  });
  const first = rows[0];
  const last = rows.at(-1);
  const plotTop = first ? first.top : 0;
  const plotBottom = last ? last.top + P.rowH : 0;
  const converged = now >= trace.convergedAt;
  const convergedX = first ? plotX(first.row, trace.convergedAt) : 0;
  const ticks = Array.from({ length: PLOT_MS / 1000 + 1 }, (_, index) => index * 1000);

  return (
    <g data-plot>
      {rows.map(({ client, top, row }) => {
        const reads = clientReads(trace, client, now);
        return (
          <g key={client} data-row={client}>
            <rect
              x={P.x}
              y={top}
              width={P.w}
              height={P.rowH}
              fill="none"
              stroke={GRID}
              strokeWidth={0.8}
            />
            {Array.from({ length: VERSIONS }, (_, version) => (
              <g key={version}>
                <path
                  d={`M${P.x} ${plotY(row, version)}H${P.x + P.w}`}
                  stroke={GRID}
                  strokeWidth={0.6}
                  strokeDasharray="2 3"
                />
                <Label x={P.levelX} y={plotY(row, version)} anchor="end" size={P.small - 1} mono>
                  {`v${version}`}
                </Label>
              </g>
            ))}
            <Label
              x={P.rowLabelX}
              y={top + P.rowH / 2}
              anchor="start"
              size={P.small + 1}
              weight={600}
              tone="on"
            >
              {copy.clients[client]}
            </Label>
            <path
              d={pathD(ackedSteps(trace, row, shown))}
              fill="none"
              stroke={FAINT}
              strokeWidth={1.6}
              strokeDasharray="4 3"
            />
            {reads.length > 0 ? (
              <path
                d={pathD(readSteps(reads, row, shown))}
                fill="none"
                stroke={INK}
                strokeWidth={1.4}
                strokeLinejoin="round"
              />
            ) : null}
            {reads.map((read) => {
              const tone = READ_TONE[readKind(read)];
              return (
                <circle
                  key={read.at}
                  cx={plotX(row, read.at)}
                  cy={plotY(row, versionOf(read.value))}
                  r={tone === "on" ? 2.6 : 3.6}
                  fill={toneColor(tone)}
                  stroke="none"
                />
              );
            })}
          </g>
        );
      })}

      {/* Where every replica holds the last write */}
      {converged ? (
        <g data-converged={trace.convergedAt}>
          <path
            d={`M${convergedX} ${plotTop}V${plotBottom}`}
            stroke={INK}
            strokeWidth={1}
            strokeDasharray="3 3"
          />
          <Label x={convergedX} y={P.convergedY} size={P.small} weight={600} tone="on" mono>
            {`${copy.converged} ${seconds(trace.convergedAt)}s`}
          </Label>
        </g>
      ) : null}

      {/* Now */}
      {now < trace.endsAt && first ? (
        <path
          d={`M${plotX(first.row, now)} ${plotTop}V${plotBottom}`}
          stroke={FAINT}
          strokeWidth={1}
        />
      ) : null}

      {ticks.map((ms) => (
        <Label
          key={ms}
          x={first ? plotX(first.row, ms) : 0}
          y={P.axisY}
          anchor={ms === 0 ? "start" : ms === PLOT_MS ? "end" : "middle"}
          size={P.small}
          mono
        >
          {`${ms / 1000}s`}
        </Label>
      ))}
    </g>
  );
}
