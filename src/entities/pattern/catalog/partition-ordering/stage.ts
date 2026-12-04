import {
  outOfOrder,
  type Appended,
  type Processed,
  type Trace,
} from "@/entities/pattern/catalog/partition-ordering/simulation";
import type { LogCell } from "@/shared/sim/logstrip";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** "A1": the key and its event number, as written in the cells. */
export const labelOf = (record: { readonly event: { key: string; seq: number } }) =>
  `${record.event.key}${record.event.seq}`;

/** Labels of the events processed before an earlier event of their key. */
export function earlyLabels(trace: Trace): ReadonlySet<string> {
  return new Set(outOfOrder(trace).map(labelOf));
}

/** A partition's cells: grey once processed, white while waiting, red when processed early. */
export function partitionCells(
  log: readonly Appended[],
  done: number,
  early: ReadonlySet<string>,
): LogCell[] {
  return log.map((record) => {
    const label = labelOf(record);
    const tone: Tone = record.offset < done ? (early.has(label) ? "fail" : "on") : "idle";
    return { tone, text: label };
  });
}

/** The processed strip: one cell per processed event, red when it came early. */
export function processedCells(processed: readonly Processed[]): LogCell[] {
  return processed.map((item) => ({
    tone: item.verdict === "early" ? "fail" : "on",
    text: labelOf(item),
  }));
}

/** Records written to each partition, in partition order. */
export function recordsPerPartition(trace: Trace): readonly number[] {
  return Array.from(
    { length: trace.partitions },
    (_, partition) => trace.appended.filter((record) => record.partition === partition).length,
  );
}

/** Slots per partition strip: room for the fullest partition, at least `min`. */
export function slotsFor(trace: Trace, min = 6): number {
  return Math.max(min, ...recordsPerPartition(trace));
}
