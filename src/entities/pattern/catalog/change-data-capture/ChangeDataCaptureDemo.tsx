import { useMemo, useRef, useState } from "react";

import { COPY, type StageCopy } from "@/entities/pattern/catalog/change-data-capture/copy";
import {
  BINLOG_FILE,
  CONFIG_NAMES,
  DURATION_MS,
  frameAt,
  runScenario,
  SNAPSHOT_MODES,
  THUMBNAIL_SCENARIO,
  TOPIC,
  type SimulationParams,
  type SnapshotMode,
} from "@/entities/pattern/catalog/change-data-capture/simulation";
import {
  BINLOG_SLOTS,
  binlogCells,
  binlogLabels,
  binlogMarkers,
  CRASH_OPTIONS,
  flushLit,
  FLUSH_RANGE,
  FLUSH_STEP,
  HOPS,
  hopTones,
  OUTCOME_TONE,
  outcomeOf,
  packetsFor,
  restartLeft,
  ROW_IDS,
  STEP_NUMBER,
  timelineOf,
  TOPIC_SLOTS,
  topicCells,
  type Hop,
  type Outcome,
} from "@/entities/pattern/catalog/change-data-capture/stage";
import { useLocale } from "@/shared/i18n/locale";
import type { ProductRow } from "@/snippets/change-data-capture/cdc";
import {
  Diagram,
  Label,
  Lane,
  Node,
  Packet,
  StepBadge,
  ValueLabel,
  type GlyphKind,
} from "@/shared/sim/diagram";
import { pointAt, type Point } from "@/shared/sim/geometry";
import { LogStrip } from "@/shared/sim/logstrip";
import {
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  RangeControl,
  Segmented,
  SwitchControl,
} from "@/shared/sim/panel";
import { toneColor, type Role, type Tone } from "@/shared/sim/palette";
import { useStageClock, type StageStatus, type StageStatusTone } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** A record's text hides while its packet is this close to either end of its lane. */
const PACKET_TEXT_CLEARANCE = 16;
/** Time the stage keeps showing the end of a run before the clock stops. */
const END_PAUSE_MS = 800;
const DEFAULT_PARAMS: SimulationParams = THUMBNAIL_SCENARIO.params;

const seconds = (ms: number) => (ms / 1000).toFixed(1);

const STATUS_TONE: Record<Outcome, StageStatusTone> = {
  consistent: "ok",
  replayed: "block",
  mismatch: "fail",
};

type Actor = "app" | "db" | "connector" | "kafka" | "consumer";
const ACTORS: readonly Actor[] = ["app", "db", "connector", "kafka", "consumer"];
const ACTOR_ROLE: Record<Actor, Role> = {
  app: "service",
  db: "store",
  connector: "worker",
  kafka: "queue",
  consumer: "service",
};
const ACTOR_GLYPH: Record<Actor, GlyphKind> = {
  app: "service",
  db: "database",
  connector: "worker",
  kafka: "queue",
  consumer: "service",
};

interface Anchor {
  readonly at: Point;
  readonly anchor: "start" | "middle" | "end";
}

interface Strip {
  readonly at: Point;
  readonly w: number;
  readonly h: number;
  readonly text: number;
}

/** Positions for one diagram size. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly node: {
    readonly w: Record<Actor, number>;
    readonly h: number;
    readonly font: number;
    readonly glyph: number;
  };
  readonly nodes: Record<Actor, Point>;
  readonly lanes: Record<Hop, readonly Point[]>;
  readonly badgeR: number;
  readonly packetR: number;
  readonly text: number;
  readonly steps: Record<Hop, { readonly badge: Point; readonly label: Anchor }>;
  /** Where a packet's op text sits, relative to the packet. */
  readonly packetText: {
    readonly dx: number;
    readonly dy: number;
    readonly anchor: Anchor["anchor"];
  };
  readonly binlog: Strip;
  readonly topic: Strip;
  readonly topicName: Anchor;
  /** Top-left of the two tables: name line, then one line per id. */
  readonly table: Point;
  readonly replica: Point;
  readonly rowGap: number;
  readonly recorded: { readonly at: Point; readonly size: number; readonly badge: Point };
  readonly replays: { readonly at: Point; readonly size: number };
  readonly outcome: {
    readonly at: Point;
    readonly size: number;
    readonly anchor: Anchor["anchor"];
  };
}

/**
 * Wide stage: the chain left to right on one line. The binlog sits under the connector's read,
 * the topic under Kafka, and the table and its replica under the two ends so their rows line up.
 */
function wideLayout(): Layout {
  return {
    width: 1000,
    height: 300,
    node: {
      w: { app: 104, db: 110, connector: 140, kafka: 110, consumer: 110 },
      h: 60,
      font: 14,
      glyph: 1.05,
    },
    nodes: {
      app: [62, 80],
      db: [215, 80],
      connector: [560, 80],
      kafka: [745, 80],
      consumer: [925, 80],
    },
    lanes: {
      commit: [
        [114, 80],
        [160, 80],
      ],
      read: [
        [270, 80],
        [490, 80],
      ],
      produce: [
        [630, 80],
        [690, 80],
      ],
      consume: [
        [800, 80],
        [870, 80],
      ],
    },
    badgeR: 12,
    packetR: 7,
    text: 13,
    steps: {
      commit: { badge: [137, 80], label: { at: [137, 34], anchor: "middle" } },
      read: { badge: [450, 80], label: { at: [450, 34], anchor: "middle" } },
      produce: { badge: [660, 80], label: { at: [660, 34], anchor: "middle" } },
      consume: { badge: [835, 80], label: { at: [835, 34], anchor: "middle" } },
    },
    packetText: { dx: 0, dy: -21, anchor: "middle" },
    binlog: { at: [285, 128], w: 190, h: 22, text: 11 },
    topic: { at: [650, 128], w: 205, h: 22, text: 10 },
    topicName: { at: [650, 172], anchor: "start" },
    table: [160, 132],
    replica: [880, 132],
    rowGap: 18,
    recorded: { at: [395, 238], size: 30, badge: [318, 210] },
    replays: { at: [752, 225], size: 30 },
    outcome: { at: [990, 280], size: 18, anchor: "end" },
  };
}

/** Narrow stage: the chain top to bottom, each log and table to the right of its part. */
function narrowLayout(): Layout {
  const x = 75;
  return {
    width: 400,
    height: 645,
    node: {
      w: { app: 120, db: 120, connector: 120, kafka: 120, consumer: 120 },
      h: 50,
      font: 13,
      glyph: 0.85,
    },
    nodes: {
      app: [x, 40],
      db: [x, 125],
      connector: [x, 305],
      kafka: [x, 410],
      consumer: [x, 545],
    },
    lanes: {
      commit: [
        [x, 65],
        [x, 100],
      ],
      read: [
        [x, 150],
        [x, 280],
      ],
      produce: [
        [x, 330],
        [x, 385],
      ],
      consume: [
        [x, 435],
        [x, 520],
      ],
    },
    badgeR: 10,
    packetR: 6,
    text: 12,
    steps: {
      commit: { badge: [x, 82], label: { at: [x + 18, 82], anchor: "start" } },
      read: { badge: [x, 190], label: { at: [x + 18, 190], anchor: "start" } },
      produce: { badge: [x, 357], label: { at: [x + 18, 357], anchor: "start" } },
      consume: { badge: [x, 478], label: { at: [x + 18, 478], anchor: "start" } },
    },
    packetText: { dx: -12, dy: 0, anchor: "end" },
    binlog: { at: [150, 232], w: 235, h: 22, text: 11 },
    topic: { at: [150, 400], w: 235, h: 20, text: 10 },
    topicName: { at: [150, 432], anchor: "start" },
    table: [160, 96],
    replica: [160, 524],
    rowGap: 18,
    recorded: { at: [290, 330], size: 24, badge: [215, 307] },
    replays: { at: [268, 478], size: 24 },
    outcome: { at: [385, 627], size: 16, anchor: "end" },
  };
}

export function ChangeDataCaptureDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState(DEFAULT_PARAMS);
  const [now, setNow] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const trace = useMemo(() => runScenario(params), [params]);
  const timeline = useMemo(() => timelineOf(trace), [trace]);
  /** How each crash choice ends with the other settings as they are, for the picker's dots. */
  const crashOutcomes = useMemo(
    () => CRASH_OPTIONS.map((crashAtMs) => outcomeOf(runScenario({ ...params, crashAtMs }))),
    [params],
  );
  const endAt = DURATION_MS + END_PAUSE_MS;
  const frame = frameAt(trace, now);
  const finished = now >= DURATION_MS;
  const outcome = outcomeOf(trace);
  const phase = frame.connector.phase;

  const status: StageStatus | null = finished
    ? { text: copy.outcomes[outcome], tone: STATUS_TONE[outcome] }
    : phase === "down"
      ? { text: copy.phases.down, tone: "fail" }
      : phase === "snapshot"
        ? { text: copy.phases.snapshot, tone: "ok" }
        : null;

  // The trace is computed up front and read at any time, so the clock moves continuously.
  useStageClock((ms) => setNow((current) => Math.min(current + ms, endAt)), now, status);

  const restart = (change: Partial<SimulationParams>) => {
    setParams((current) => ({ ...current, ...change }));
    setNow(0);
  };

  const L = narrow ? narrowLayout() : wideLayout();
  const packets = packetsFor(trace, timeline, now);
  const laneTones = hopTones(packets);
  const left = restartLeft(timeline, now);
  const flushing = flushLit(timeline, now);
  const replayed = frame.counters.replayed;
  const skipped = frame.consumer.skipped;
  const recorded = frame.connector.recorded;

  const stepName = (hop: Hop) =>
    hop === "read" && phase === "snapshot" ? copy.snapshotRead : copy.steps[hop];

  return (
    <section aria-label={copy.title} className="grid w-full gap-4 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1000px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Wires */}
          {HOPS.map((hop) => (
            <Lane key={hop} points={L.lanes[hop]} tone={laneTones[hop] ?? "idle"} weight={1.8} />
          ))}

          {/* Components; the connector goes red while down, with the restart wait as a ring */}
          {ACTORS.map((actor) => {
            const [x, y] = L.nodes[actor];
            const down = actor === "connector" && phase === "down";
            return (
              <Node
                key={actor}
                x={x}
                y={y}
                w={L.node.w[actor]}
                h={L.node.h}
                role={ACTOR_ROLE[actor]}
                glyph={ACTOR_GLYPH[actor]}
                label={copy.nodes[actor]}
                tone={down ? "fail" : undefined}
                fontSize={L.node.font}
                glyphScale={L.node.glyph}
                {...(down && left !== null ? { countdown: left } : {})}
              />
            );
          })}

          {/* The binlog: the connector's read position above, the recorded offset below */}
          <LogStrip
            x={L.binlog.at[0]}
            y={L.binlog.at[1]}
            w={L.binlog.w}
            h={L.binlog.h}
            slots={BINLOG_SLOTS}
            cells={binlogCells(frame)}
            labels={binlogLabels()}
            markers={binlogMarkers(frame, { read: copy.readMark })}
            textSize={L.binlog.text}
          />
          <g data-recorded={recorded?.pos ?? "none"}>
            <StepBadge
              x={L.recorded.badge[0]}
              y={L.recorded.badge[1]}
              n={FLUSH_STEP}
              tone={flushing ? "on" : "idle"}
              r={L.badgeR}
            />
            <ValueLabel
              x={L.recorded.at[0]}
              y={L.recorded.at[1]}
              size={L.recorded.size}
              captionSize={L.text}
              caption={copy.flush}
              value={recorded?.snapshotDone ? recorded.pos : "-"}
              tone={recorded?.snapshotDone ? "on" : "idle"}
              sub={BINLOG_FILE}
            />
          </g>

          {/* The topic, with the consumer's offset above it */}
          <g>
            <title>{copy.topicTip}</title>
            <LogStrip
              x={L.topic.at[0]}
              y={L.topic.at[1]}
              w={L.topic.w}
              h={L.topic.h}
              slots={TOPIC_SLOTS}
              cells={topicCells(frame, timeline)}
              markers={[{ at: frame.consumer.offset, side: "above", tone: "on" }]}
              textSize={L.topic.text}
              gap={2}
            />
          </g>
          <Label
            x={L.topicName.at[0]}
            y={L.topicName.at[1]}
            anchor={L.topicName.anchor}
            size={L.text - 2}
            mono
          >
            {TOPIC}
          </Label>
          <ValueLabel
            x={L.replays.at[0]}
            y={L.replays.at[1]}
            size={L.replays.size}
            captionSize={L.text}
            caption={copy.replayed}
            value={replayed}
            tone={replayed > 0 ? "block" : "idle"}
            sub={copy.skipped(skipped)}
          />

          {/* The table and the replica, row by row */}
          <Rows L={L} at={L.table} name="products" rows={frame.table} />
          <Rows
            L={L}
            at={L.replica}
            name={copy.replica}
            rows={frame.consumer.replica}
            against={frame.table}
            finished={finished}
          />

          {/* Records in flight */}
          {packets.map((packet) => {
            const lane = L.lanes[packet.hop];
            const [x, y] = pointAt(lane, packet.t);
            // The record's text shows once the packet is clear of the nodes at the lane's ends.
            const [first, last] = [lane[0]!, lane.at(-1)!];
            const clear = Math.min(
              Math.hypot(x - first[0], y - first[1]),
              Math.hypot(x - last[0], y - last[1]),
            );
            return (
              <g key={packet.id}>
                <Packet
                  points={L.lanes[packet.hop]}
                  t={packet.t}
                  tone={packet.tone}
                  r={L.packetR}
                />
                {clear < PACKET_TEXT_CLEARANCE ? null : (
                  <Label
                    x={x + L.packetText.dx}
                    y={y + L.packetText.dy}
                    anchor={L.packetText.anchor}
                    size={L.text - 1}
                    weight={600}
                    tone={packet.tone}
                    mono
                  >
                    {packet.text}
                  </Label>
                )}
              </g>
            );
          })}

          {/* Numbered steps */}
          {HOPS.map((hop) => {
            const spot = L.steps[hop];
            const tone = laneTones[hop] ?? "idle";
            const lit = tone !== "idle";
            return (
              <g key={hop}>
                <StepBadge
                  x={spot.badge[0]}
                  y={spot.badge[1]}
                  n={STEP_NUMBER[hop]}
                  tone={tone}
                  r={L.badgeR}
                />
                <Label
                  x={spot.label.at[0]}
                  y={spot.label.at[1]}
                  anchor={spot.label.anchor}
                  size={L.text}
                  weight={lit ? 600 : 500}
                  tone={lit ? tone : "idle"}
                  mono={hop !== "consume"}
                >
                  {stepName(hop)}
                </Label>
              </g>
            );
          })}

          {/* Outcome once the run has ended */}
          <g data-outcome={finished ? outcome : "running"}>
            {finished ? <title>{copy.outcomeTip[outcome]}</title> : null}
            <ValueLabel
              x={L.outcome.at[0]}
              y={L.outcome.at[1]}
              size={L.outcome.size}
              captionSize={L.text}
              anchor={L.outcome.anchor}
              caption={copy.outcome}
              value={finished ? copy.outcomes[outcome] : "-"}
              tone={finished ? OUTCOME_TONE[outcome] : "idle"}
            />
          </g>
        </Diagram>
      </div>

      <div className="border-t border-slate-300/70 px-2 pt-4 sm:px-4">
        <ControlColumns template="minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.2fr)">
          <ControlColumn title={copy.connectorTitle} tip={copy.connectorTip} restarts>
            <ChoiceControl<SnapshotMode>
              label={copy.snapshotMode}
              param={CONFIG_NAMES.snapshotMode}
              value={params.snapshotMode}
              options={SNAPSHOT_MODES.map((value) => ({
                value,
                label: <span className="font-mono">{copy.snapshotModes[value]}</span>,
              }))}
              onChange={(snapshotMode) => restart({ snapshotMode })}
            />
            <SwitchControl
              label={copy.tombstones}
              spec={CONFIG_NAMES.tombstonesOnDelete}
              checked={params.tombstonesOnDelete}
              onChange={(tombstonesOnDelete) => restart({ tombstonesOnDelete })}
            />
          </ControlColumn>
          <ControlColumn title={copy.workerTitle} tip={copy.workerTip} restarts>
            <RangeControl
              label={copy.flushInterval}
              param={CONFIG_NAMES.offsetFlushIntervalMs}
              value={params.offsetFlushIntervalMs}
              min={FLUSH_RANGE.min}
              max={FLUSH_RANGE.max}
              step={FLUSH_RANGE.step}
              format={(value) => `${value}`}
              onChange={(offsetFlushIntervalMs) => restart({ offsetFlushIntervalMs })}
            />
          </ControlColumn>
          <ControlColumn title={copy.crashTitle} tip={copy.crashTip} restarts>
            <CrashPicker
              copy={copy}
              value={params.crashAtMs}
              outcomes={crashOutcomes}
              onChange={(crashAtMs) => restart({ crashAtMs })}
            />
            <span className="min-w-0 truncate text-[12px] leading-tight text-slate-500">
              {params.crashAtMs === null
                ? copy.noCrash
                : copy.crashDetail(seconds(params.crashAtMs))}
            </span>
          </ControlColumn>
        </ControlColumns>
      </div>
    </section>
  );
}

/**
 * A table as a name line and one line per product id. With `against`, rows that differ from it
 * are muted while the run goes on and red once it has ended.
 */
function Rows({
  L,
  at,
  name,
  rows,
  against,
  finished = false,
}: {
  readonly L: Layout;
  readonly at: Point;
  readonly name: string;
  readonly rows: readonly ProductRow[];
  readonly against?: readonly ProductRow[];
  readonly finished?: boolean;
}) {
  const size = L.text - 1;
  return (
    <g>
      <Label x={at[0]} y={at[1]} anchor="start" size={size} weight={600} tone="on" mono>
        {name}
      </Label>
      {ROW_IDS.map((id, index) => {
        const row = rows.find((candidate) => candidate.id === id);
        const expected = against?.find((candidate) => candidate.id === id);
        const differs = against !== undefined && JSON.stringify(row) !== JSON.stringify(expected);
        const tone: Tone = differs ? (finished ? "fail" : "idle") : row ? "on" : "idle";
        return (
          <Label
            key={id}
            x={at[0]}
            y={at[1] + (index + 1) * L.rowGap + 2}
            anchor="start"
            size={size}
            weight={differs && finished ? 600 : 400}
            tone={tone}
            mono
          >
            {row ? `${row.id} ${row.name} ${row.price}` : `${id} -`}
          </Label>
        );
      })}
    </g>
  );
}

/** Crash times as segments, each with a dot in the tone of how the run ends. */
function CrashPicker({
  copy,
  value,
  outcomes,
  onChange,
}: {
  readonly copy: StageCopy;
  readonly value: number | null;
  readonly outcomes: readonly Outcome[];
  readonly onChange: (value: number | null) => void;
}) {
  const key = (ms: number | null) => (ms === null ? "none" : String(ms));
  return (
    <Segmented<string>
      label={copy.crashTitle}
      value={key(value)}
      options={CRASH_OPTIONS.map((ms, index) => {
        const outcome = outcomes[index] ?? "consistent";
        return {
          value: key(ms),
          label: (
            <span
              className={`inline-flex items-center gap-1.5 ${ms === null ? "" : "font-mono"}`}
              title={copy.outcomes[outcome]}
            >
              {ms === null ? copy.crashNone : `${seconds(ms)}s`}
              <span
                aria-hidden="true"
                className="inline-block size-1.5 rounded-full"
                style={{ backgroundColor: toneColor(OUTCOME_TONE[outcome]) }}
              />
              <span className="sr-only">{copy.outcomes[outcome]}</span>
            </span>
          ),
        };
      })}
      onChange={(next) => onChange(next === "none" ? null : Number(next))}
    />
  );
}
