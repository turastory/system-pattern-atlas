import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/eventual-consistency/copy";
import {
  REPLICAS,
  run,
  stateAt,
  type Params,
  type ReplicaName,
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
  READ_TONE,
  readKind,
  readSteps,
  repairedRecently,
  VERSIONS,
  versionOf,
  writerView,
  type PlotRow,
} from "@/entities/pattern/catalog/eventual-consistency/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import { pathD, type Point } from "@/shared/sim/geometry";
import { FAINT, GRID, INK, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 250;
const WRITER: Point = [44, 64];
const REPLICA_X = 176;
const REPLICA_Y: Record<ReplicaName, number> = { r1: 26, r2: 64, r3: 102 };
const READER_Y = { A: 30, B: 92 } as const;
const READER_X = 308;
const RW = 64;
const RH = 28;

const writeLane = (replica: ReplicaName): readonly Point[] => [
  [WRITER[0] + 35, WRITER[1]],
  [REPLICA_X - RW / 2, REPLICA_Y[replica]],
];
const readLane = (reader: "A" | "B", replica: ReplicaName): readonly Point[] => [
  [READER_X - 35, READER_Y[reader]],
  [REPLICA_X + RW / 2, REPLICA_Y[replica]],
];

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/**
 * One fixed run of the eventual consistency model, looping like a card thumbnail: no controls.
 * The writer sends to the three replicas, the readers read them, and the plot under the diagram
 * shows each read's version against the newest acknowledged write (dashed).
 */
export function EventualConsistencyScene({ params }: { readonly params: Params }) {
  const copy = COPY[useLocale()];
  const trace = useMemo(() => run(params), [params]);
  const time = useLoopTime(trace.endsAt + HOLD_MS, trace.endsAt + 1);
  const now = Math.min(time, trace.endsAt);
  const ended = time >= trace.endsAt;
  const { state } = stateAt(trace, now);
  const tones = laneTones(trace, now);
  const messages = messagesAt(trace, now);
  const newest = newestStarted(trace, now);
  const repaired = repairedRecently(trace, now);
  const writer = writerView(trace, now);
  const anomalies = anomaliesUntil(trace, now);
  const row: PlotRow = { x: 64, w: 276, base: 206, step: 26, spanMs: trace.endsAt };
  const reads = clientReads(trace, "writer", now)
    .concat(clientReads(trace, "A", now), clientReads(trace, "B", now))
    .filter((read) => readKind(read) !== "fresh");

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {REPLICAS.map((replica) => (
        <Lane
          key={`w-${replica}`}
          points={writeLane(replica)}
          tone={tones.write[replica]}
          weight={1.3}
          arrow={false}
        />
      ))}
      {(["A", "B"] as const).flatMap((reader) =>
        REPLICAS.map((replica) => (
          <Lane
            key={`r-${reader}-${replica}`}
            points={readLane(reader, replica)}
            tone={tones.read[reader][replica]}
            weight={1}
            arrow={false}
          />
        )),
      )}
      {messages.map((message) => (
        <Packet key={message.id} points={writeLane(message.to)} t={message.t} tone="on" r={3.5} />
      ))}
      <Node
        x={WRITER[0]}
        y={WRITER[1]}
        w={70}
        h={40}
        radius={8}
        role="client"
        glyph="client"
        glyphScale={0.7}
        label={copy.clients.writer}
        fontSize={11}
      />
      {REPLICAS.map((replica) => {
        const cell = state.replicas[replica];
        const current = newest > 0 && cell.timestamp === newest;
        return (
          <Node
            key={replica}
            x={REPLICA_X}
            y={REPLICA_Y[replica]}
            w={RW}
            h={RH}
            radius={6}
            role="store"
            label={`${replica} ${cell.value}`}
            fontSize={11}
            {...(repaired.has(replica) ? { tone: "probe" as const } : {})}
          >
            {current ? (
              <circle
                cx={REPLICA_X + RW / 2 - 7}
                cy={REPLICA_Y[replica] - RH / 2 + 7}
                r={2.5}
                fill={INK}
              />
            ) : null}
          </Node>
        );
      })}
      {(["A", "B"] as const).map((reader) => {
        const last = state.lastRead[reader];
        return (
          <g key={reader}>
            <Node
              x={READER_X}
              y={READER_Y[reader]}
              w={70}
              h={30}
              radius={6}
              role="client"
              label={copy.clients[reader]}
              fontSize={11}
            />
            {last ? (
              <Label
                x={READER_X}
                y={READER_Y[reader] + 24}
                size={9}
                weight={600}
                tone={READ_TONE[readKind(last)]}
              >
                {copy.readValue(last.value)}
              </Label>
            ) : null}
          </g>
        );
      })}
      <Label x={WRITER[0]} y={98} size={9}>
        {copy.acked}
      </Label>
      <Label x={WRITER[0]} y={112} size={11} weight={700} tone="on" mono>
        {writer.acked ? writer.acked.value : "-"}
      </Label>
      {state.lastRead.writer ? (
        <Label
          x={WRITER[0]}
          y={28}
          size={9}
          weight={600}
          tone={READ_TONE[readKind(state.lastRead.writer)]}
        >
          {copy.readValue(state.lastRead.writer.value)}
        </Label>
      ) : null}

      <rect
        x={row.x}
        y={row.base - (VERSIONS - 1) * row.step - 10}
        width={row.w}
        height={(VERSIONS - 1) * row.step + 20}
        fill="none"
        stroke={GRID}
        strokeWidth={0.8}
      />
      {Array.from({ length: VERSIONS }, (_, version) => (
        <Label key={version} x={row.x - 6} y={plotY(row, version)} anchor="end" size={9} mono>
          {`v${version}`}
        </Label>
      ))}
      <path
        d={pathD(ackedSteps(trace, row, now))}
        fill="none"
        stroke={FAINT}
        strokeWidth={1.4}
        strokeDasharray="4 3"
      />
      {(["A", "B"] as const).map((reader) => (
        <path
          key={reader}
          d={pathD(readSteps(clientReads(trace, reader, now), row, now))}
          fill="none"
          stroke={INK}
          strokeWidth={1.1}
          opacity={reader === "A" ? 1 : 0.55}
        />
      ))}
      {reads.map((read) => (
        <circle
          key={`${read.client}-${read.at}`}
          cx={plotX(row, read.at)}
          cy={plotY(row, versionOf(read.value))}
          r={3}
          fill={toneColor(READ_TONE[readKind(read)])}
        />
      ))}

      <Label
        x={10}
        y={238}
        anchor="start"
        size={11}
        weight={650}
        tone={anomalies.stale > 0 ? "block" : "on"}
      >
        {`${copy.stale} ${anomalies.stale}/${anomalies.reads}`}
      </Label>
      <Label
        x={150}
        y={238}
        anchor="start"
        size={11}
        weight={650}
        tone={anomalies.back > 0 ? "fail" : "on"}
      >
        {copy.back(anomalies.back)}
      </Label>
      <Label
        x={342}
        y={238}
        anchor="end"
        size={ended ? 12 : 11}
        weight={ended ? 700 : 500}
        tone="on"
      >
        {state.phase === "idle" ? "" : copy.phases[state.phase]}
      </Label>
    </Diagram>
  );
}
