import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/change-data-capture/copy";
import {
  frameAt,
  runScenario,
  type SimulationParams,
} from "@/entities/pattern/catalog/change-data-capture/simulation";
import {
  BINLOG_SLOTS,
  binlogCells,
  binlogLabels,
  binlogMarkers,
  hopTones,
  outcomeOf,
  OUTCOME_TONE,
  packetsFor,
  restartLeft,
  ROW_IDS,
  timelineOf,
  topicCells,
  TOPIC_SLOTS,
  type Hop,
} from "@/entities/pattern/catalog/change-data-capture/stage";
import { useLocale } from "@/shared/i18n/locale";
import type { ProductRow } from "@/snippets/change-data-capture/cdc";
import { Diagram, Label, Lane, Node, Packet, type GlyphKind } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip, type LogCell } from "@/shared/sim/logstrip";
import type { Role } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 262;
const W = 72;
const H = 42;
const Y = 34;

type Actor = "db" | "connector" | "kafka" | "consumer";

/** The card thumbnail's row of nodes at about twice the size, with the logs and rows below. */
const NODES: readonly { actor: Actor; x: number; role: Role; glyph: GlyphKind }[] = [
  { actor: "db", x: 40, role: "store", glyph: "database" },
  { actor: "connector", x: 128, role: "worker", glyph: "worker" },
  { actor: "kafka", x: 216, role: "queue", glyph: "queue" },
  { actor: "consumer", x: 304, role: "service", glyph: "service" },
];

const LANES: Partial<Record<Hop, readonly Point[]>> = {
  read: [
    [76, Y],
    [92, Y],
  ],
  produce: [
    [164, Y],
    [180, Y],
  ],
  consume: [
    [252, Y],
    [268, Y],
  ],
};

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 1_800;
/** Room after the consumer's last read before the run counts as ended. */
const TAIL_MS = 300;

const rowCells = (rows: readonly ProductRow[], against?: readonly ProductRow[], ended = false) =>
  ROW_IDS.map((id): LogCell | undefined => {
    const row = rows.find((candidate) => candidate.id === id);
    const expected = against?.find((candidate) => candidate.id === id);
    const differs = against !== undefined && JSON.stringify(row) !== JSON.stringify(expected);
    if (!row) return differs && ended ? { tone: "fail", text: "", dashed: true } : undefined;
    return { tone: differs ? (ended ? "fail" : "idle") : "on", text: String(row.id) };
  });

/**
 * One fixed run of the change data capture model, looping like a card thumbnail: no controls.
 * The binlog shows the connector's read position above and the recorded offset below; the
 * table and the replica sit row by row under the topic.
 */
export function ChangeDataCaptureScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const { trace, timeline, endsAt } = useMemo(() => {
    const run = runScenario(params);
    const lines = timelineOf(run);
    return { trace: run, timeline: lines, endsAt: (lines.consumedAt.at(-1) ?? 0) + TAIL_MS };
  }, [params]);
  const time = useLoopTime(endsAt + HOLD_MS, endsAt + 1);
  const ended = time >= endsAt;
  const frame = frameAt(trace, Math.min(time, endsAt));
  const packets = packetsFor(trace, timeline, time);
  const tones = hopTones(packets);
  const down = frame.connector.phase === "down";
  const left = restartLeft(timeline, time);
  const recorded = frame.connector.recorded;
  const outcome = outcomeOf(trace);
  const moving = packets.at(-1);
  const caption = down
    ? copy.phases.down
    : frame.connector.phase === "snapshot"
      ? copy.phases.snapshot
      : moving
        ? `${copy.steps[moving.hop]} ${moving.text}`
        : null;
  const names: Record<Actor, string> = {
    db: copy.nodes.db,
    connector: copy.scene.connector,
    kafka: copy.nodes.kafka,
    consumer: copy.nodes.consumer,
  };

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.outcomes[outcome]}>
      {(Object.keys(LANES) as Hop[]).map((hop) => (
        <Lane key={hop} points={LANES[hop] ?? []} tone={tones[hop] ?? "idle"} weight={1.4} />
      ))}
      {NODES.map((node) => (
        <Node
          key={node.actor}
          x={node.x}
          y={Y}
          w={W}
          h={H}
          radius={8}
          role={node.role}
          glyph={node.glyph}
          glyphScale={0.75}
          label={names[node.actor]}
          fontSize={10}
          tone={node.actor === "connector" && down ? "fail" : undefined}
          {...(node.actor === "connector" && down && left !== null ? { countdown: left } : {})}
        />
      ))}
      {packets.map((packet) =>
        LANES[packet.hop] ? (
          <Packet
            key={packet.id}
            points={LANES[packet.hop] ?? []}
            t={packet.t}
            tone={packet.tone}
            r={4}
          />
        ) : null,
      )}

      <Label x={10} y={88} anchor="start" size={11} mono>
        binlog
      </Label>
      <LogStrip
        x={64}
        y={80}
        w={180}
        h={18}
        slots={BINLOG_SLOTS}
        cells={binlogCells(frame)}
        labels={binlogLabels()}
        markers={binlogMarkers(frame)}
        textSize={10}
        labelSize={9}
      />
      <Label x={342} y={86} anchor="end" size={10}>
        {copy.scene.recorded}
      </Label>
      <Label
        x={342}
        y={104}
        anchor="end"
        size={14}
        weight={650}
        tone={recorded ? "on" : "idle"}
        mono
      >
        {recorded?.snapshotDone ? recorded.pos : "-"}
      </Label>

      <Label x={10} y={150} anchor="start" size={11} mono>
        topic
      </Label>
      <LogStrip
        x={64}
        y={142}
        w={278}
        h={16}
        slots={TOPIC_SLOTS}
        cells={topicCells(frame, timeline)}
        textSize={9}
      />

      <Label x={10} y={186} anchor="start" size={11}>
        {copy.scene.table}
      </Label>
      <LogStrip
        x={64}
        y={177}
        w={100}
        h={16}
        slots={ROW_IDS.length}
        gap={4}
        cells={rowCells(frame.table)}
        textSize={10}
      />
      <Label x={10} y={210} anchor="start" size={11}>
        {copy.replica}
      </Label>
      <LogStrip
        x={64}
        y={201}
        w={100}
        h={16}
        slots={ROW_IDS.length}
        gap={4}
        cells={rowCells(frame.consumer.replica, frame.table, ended)}
        textSize={10}
      />
      <Label
        x={342}
        y={186}
        anchor="end"
        size={11}
        tone={frame.counters.replayed > 0 ? "block" : "idle"}
      >
        {`${copy.replayed} ${frame.counters.replayed}`}
      </Label>
      <Label
        x={342}
        y={210}
        anchor="end"
        size={11}
        tone={frame.consumer.skipped > 0 ? "block" : "idle"}
      >
        {copy.skipped(frame.consumer.skipped)}
      </Label>

      {ended ? (
        <Label x={342} y={248} anchor="end" size={12} weight={700} tone={OUTCOME_TONE[outcome]}>
          {copy.outcomes[outcome]}
        </Label>
      ) : caption ? (
        <Label x={342} y={248} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      ) : null}
    </Diagram>
  );
}
