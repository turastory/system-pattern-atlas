import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/partition-ordering/copy";
import {
  runScenario,
  snapshotAt,
  type SimulationParams,
} from "@/entities/pattern/catalog/partition-ordering/simulation";
import {
  earlyLabels,
  partitionCells,
  processedCells,
  recordsPerPartition,
  slotsFor,
} from "@/entities/pattern/catalog/partition-ordering/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip } from "@/shared/sim/logstrip";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 238;
const CENTER_Y = 92;
const ROW_GAP = 34;
const STRIP = { x: 100, w: 160, h: 18 } as const;
const PRODUCER: Point = [32, CENTER_Y];
const CONSUMER_X = 292;
const PROCESSED = { x: 16, y: 186, w: 320, h: 16 } as const;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

const rowY = (partition: number, rows: number) =>
  CENTER_Y - ((rows - 1) * ROW_GAP) / 2 + partition * ROW_GAP;

/**
 * One fixed run of the ordering model, looping with no controls: the producer on the left sends
 * records into the partitions (one strip each), each partition's consumer on the right works
 * through it, and the strip at the bottom lists events in the order they were processed. A red
 * cell is an event processed before an earlier event of its key.
 */
export function PartitionOrderingScene({
  params,
  showWaiting = false,
}: {
  readonly params: SimulationParams;
  /** Show how many records wait behind each consumer (the hot partition chapter). */
  readonly showWaiting?: boolean;
}) {
  const copy = COPY[useLocale()];
  const { trace, early, slots } = useMemo(() => {
    const run = runScenario(params);
    return { trace: run, early: earlyLabels(run), slots: slotsFor(run) };
  }, [params]);
  const time = useLoopTime(trace.endsAt + HOLD_MS, trace.endsAt + 1);
  const ended = time >= trace.endsAt;
  const snap = snapshotAt(trace, time);
  const rows = trace.partitions;
  const visible = Array.from({ length: rows }, (_, p) => p).filter((p) => p < snap.partitions);
  const textSize = Math.min(10, ((STRIP.w - 2 * (slots - 1)) / slots) * 0.62);
  const lateCount = early.size;

  // Packets stop at the lane's end, before the partition label; the record then appears in its cell.
  const laneTo = (partition: number): readonly Point[] => [
    [PRODUCER[0] + 25, PRODUCER[1]],
    [STRIP.x - 24, rowY(partition, rows)],
  ];

  const failing = snap.flying.find((send) => send.failed);
  const rejecting = snap.flying.find((send) => send.rejected);
  const caption = failing ? copy.sendFailed : rejecting ? copy.rejected : null;
  const grown = snap.partitions > params.partitions;
  const outcome = showWaiting
    ? copy.outcome.load(recordsPerPartition(trace).join(", "))
    : lateCount > 0
      ? copy.outcome.early(lateCount)
      : copy.outcome.inOrder;

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={10} y={12} anchor="start" size={10} tone={grown ? "block" : "on"} mono>
        {copy.grew(snap.partitions)}
      </Label>
      {visible.map((partition) => {
        const busy = snap.flying.some((send) => send.partition === partition);
        return (
          <Lane
            key={`lane-${partition}`}
            points={laneTo(partition)}
            tone={busy ? "on" : "idle"}
            weight={1.2}
            arrow={false}
          />
        );
      })}
      <Node
        x={PRODUCER[0]}
        y={PRODUCER[1]}
        w={50}
        h={32}
        radius={7}
        role="client"
        glyph="service"
        glyphScale={0.55}
        label={copy.producer}
        fontSize={9}
      />
      {visible.map((partition) => {
        const y = rowY(partition, rows);
        const log = snap.logs[partition] ?? [];
        const done = snap.done[partition] ?? 0;
        const waiting = log.length - done;
        return (
          <g key={partition}>
            <Label x={STRIP.x - 5} y={y} anchor="end" size={10} mono>
              {copy.partition(partition)}
            </Label>
            <LogStrip
              x={STRIP.x}
              y={y - STRIP.h / 2}
              w={STRIP.w}
              h={STRIP.h}
              slots={slots}
              cells={partitionCells(log, done, early)}
              markers={[{ at: done, side: "below", tone: "on" }]}
              textSize={textSize}
              markerSize={5}
            />
            <Lane
              points={[
                [STRIP.x + STRIP.w + 2, y],
                [CONSUMER_X - 18, y],
              ]}
              tone={snap.working[partition] ? "on" : "idle"}
              weight={1.2}
              arrow={false}
            />
            <Node
              x={CONSUMER_X}
              y={y}
              w={36}
              h={22}
              radius={5}
              role="worker"
              label={copy.consumer(partition)}
              fontSize={10}
            />
            {showWaiting && waiting > 0 ? (
              <Label x={CONSUMER_X + 22} y={y} anchor="start" size={9} tone="block" mono>
                {waiting}
              </Label>
            ) : null}
          </g>
        );
      })}
      {snap.flying.map((send) => {
        const path = laneTo(send.partition);
        if (send.failed) {
          return send.t < 0.5 ? (
            <Packet key={`${send.index}-f`} points={path} t={send.t} r={3.5} />
          ) : (
            <Packet key={`${send.index}-f`} points={path} t={0.5} tone="fail" r={4} mark="x" />
          );
        }
        return (
          <Packet
            key={`${send.index}-${send.sentAt}`}
            points={path}
            t={send.t}
            tone={send.rejected ? (send.t > 0.7 ? "block" : "on") : "on"}
            r={3.5}
            {...(send.rejected && send.t > 0.7 ? { mark: "x" as const } : {})}
          />
        );
      })}

      <Label x={PROCESSED.x} y={PROCESSED.y - 10} anchor="start" size={9}>
        {copy.processed}
      </Label>
      <LogStrip
        x={PROCESSED.x}
        y={PROCESSED.y}
        w={PROCESSED.w}
        h={PROCESSED.h}
        slots={Math.max(12, params.workload.length)}
        cells={processedCells(snap.processed)}
        textSize={Math.min(9, (PROCESSED.w / Math.max(12, params.workload.length)) * 0.48)}
      />

      {ended ? (
        <Label
          x={342}
          y={226}
          anchor="end"
          size={12}
          weight={700}
          tone={lateCount > 0 ? "fail" : showWaiting ? "block" : "on"}
        >
          {outcome}
        </Label>
      ) : caption ? (
        <Label x={342} y={226} anchor="end" size={11} tone={failing ? "fail" : "block"}>
          {caption}
        </Label>
      ) : null}
    </Diagram>
  );
}
