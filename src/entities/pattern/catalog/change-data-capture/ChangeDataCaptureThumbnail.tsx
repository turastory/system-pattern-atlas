import { COPY } from "@/entities/pattern/catalog/change-data-capture/copy";
import {
  frameAt,
  runScenario,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/change-data-capture/simulation";
import {
  BINLOG_SLOTS,
  binlogCells,
  binlogMarkers,
  hopTones,
  packetsFor,
  restartLeft,
  timelineOf,
  type Hop,
} from "@/entities/pattern/catalog/change-data-capture/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet, type GlyphKind } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip } from "@/shared/sim/logstrip";
import type { Role } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card computes its trace once. */
const TRACE = runScenario(THUMBNAIL_SCENARIO.params);
const TIMELINE = timelineOf(TRACE);

const W = 30;
const H = 24;
const Y = 30;
/** The detail stage's wide layout without the application: DB, connector, Kafka, consumer. */
const NODES: readonly { x: number; role: Role; glyph: GlyphKind }[] = [
  { x: 20, role: "store", glyph: "database" },
  { x: 72, role: "worker", glyph: "worker" },
  { x: 120, role: "queue", glyph: "queue" },
  { x: 158, role: "service", glyph: "service" },
];
const LANES: Partial<Record<Hop, readonly Point[]>> = {
  read: [
    [35, Y],
    [57, Y],
  ],
  produce: [
    [87, Y],
    [105, Y],
  ],
  consume: [
    [135, Y],
    [143, Y],
  ],
};

/**
 * The card loop: the same model and stage helpers as the detail simulation. The connector reads
 * the binlog (read position above, recorded offset below), crashes after sending the delete,
 * restarts from the recorded offset and sends the delete again (amber).
 */
export function ChangeDataCaptureThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const frame = frameAt(TRACE, time);
  const packets = packetsFor(TRACE, TIMELINE, time).filter((packet) => packet.hop !== "commit");
  const tones = hopTones(packets);
  const down = frame.connector.phase === "down";
  const left = restartLeft(TIMELINE, time);
  const recorded = frame.connector.recorded;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {(Object.keys(LANES) as Hop[]).map((hop) => (
            <Lane key={hop} points={LANES[hop] ?? []} tone={tones[hop] ?? "idle"} weight={1} />
          ))}
          {NODES.map((node, index) => (
            <Node
              key={node.x}
              x={node.x}
              y={Y}
              w={W}
              h={H}
              radius={6}
              role={node.role}
              glyph={node.glyph}
              glyphScale={0.6}
              tone={index === 1 && down ? "fail" : undefined}
              {...(index === 1 && down && left !== null ? { countdown: left } : {})}
            />
          ))}
          {packets.map((packet) => (
            <Packet
              key={packet.id}
              points={LANES[packet.hop] ?? []}
              t={packet.t}
              tone={packet.tone}
              r={2.6}
            />
          ))}
          <LogStrip
            x={10}
            y={66}
            w={110}
            h={14}
            slots={BINLOG_SLOTS}
            cells={binlogCells(frame)}
            markers={binlogMarkers(frame)}
            textSize={7}
            markerSize={6}
          />
          <Label x={150} y={74} size={13} weight={650} tone={recorded ? "on" : "idle"} mono>
            {recorded?.snapshotDone ? recorded.pos : "-"}
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
