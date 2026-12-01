import {
  COMMITS,
  FIRST_POSITION,
  POSITION_STEP,
  RESTART_MS,
  type Frame,
  type SimulationParams,
  type TopicRecord,
  type Trace,
} from "@/entities/pattern/catalog/change-data-capture/simulation";
import type { LogCell, LogMarker } from "@/shared/sim/logstrip";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** The wires: the app's commit, the connector's read, its produce, the consumer's apply. */
export type Hop = "commit" | "read" | "produce" | "consume";
export const HOPS: readonly Hop[] = ["commit", "read", "produce", "consume"];

/** Step numbers in the order of events; 4 is Kafka Connect recording the offset. */
export const STEP_NUMBER: Record<Hop, number> = { commit: 1, read: 2, produce: 3, consume: 5 };
export const FLUSH_STEP = 4;

/** Drawing times for a packet on each wire, ending when the model records the step. */
const COMMIT_TRAVEL_MS = 250;
const READ_TRAVEL_MS = 100;
const PRODUCE_TRAVEL_MS = 80;
const CONSUME_TRAVEL_MS = 100;
/** How long the offset-flush badge stays lit after Kafka Connect records an offset. */
const FLUSH_LIT_MS = 300;

/** Binlog cells: one per scheduled commit. */
export const BINLOG_SLOTS = COMMITS.length;
/** Topic cells: enough for every control combination (pinned in stage.test.ts). */
export const TOPIC_SLOTS = 14;

/**
 * Crash times the stage offers, null for none. Each leaves the consumer time to read the whole
 * topic before the run ends, so the outcome is never just lag (pinned in stage.test.ts).
 */
export const CRASH_OPTIONS: readonly (number | null)[] = [null, 500, 2_500, 3_500, 4_000];

export type Outcome = "consistent" | "replayed" | "mismatch";

export const OUTCOME_TONE: Record<Outcome, Tone> = {
  consistent: "on",
  replayed: "block",
  mismatch: "fail",
};

/** How a run ends: a replica that differs from the table, or one that matches after replays. */
export function outcomeOf(trace: Trace): Outcome {
  if (trace.mismatched.length > 0) return "mismatch";
  return trace.final.counters.replayed > 0 ? "replayed" : "consistent";
}

/** Events of a run that the model leaves implicit in its frames, read off once per trace. */
export interface Timeline {
  /** When the consumer read each topic offset. */
  readonly consumedAt: readonly number[];
  /** Offsets the replica skipped as already applied. */
  readonly skipped: ReadonlySet<number>;
  /** When Kafka Connect recorded an offset. */
  readonly flushes: readonly number[];
  readonly crash: { readonly at: number; readonly restartAt: number } | null;
}

export function timelineOf(trace: Trace): Timeline {
  const consumedAt: number[] = [];
  const skipped = new Set<number>();
  const flushes: number[] = [];
  let crash: Timeline["crash"] = null;
  let previous: Frame | null = null;
  for (const frame of trace.frames) {
    const offset = previous?.consumer.offset ?? 0;
    if (frame.consumer.offset > offset) {
      consumedAt[offset] = frame.at;
      if (frame.consumer.skipped > (previous?.consumer.skipped ?? 0)) skipped.add(offset);
    }
    if (frame.counters.flushes > (previous?.counters.flushes ?? 0)) flushes.push(frame.at);
    if (!crash && frame.connector.phase === "down")
      crash = { at: frame.at, restartAt: frame.at + RESTART_MS };
    previous = frame;
  }
  return { consumedAt, skipped, flushes, crash };
}

/** Share of the restart wait still left while the connector is down, else null. */
export function restartLeft(timeline: Timeline, now: number): number | null {
  const { crash } = timeline;
  if (!crash || now < crash.at || now >= crash.restartAt) return null;
  return (crash.restartAt - now) / RESTART_MS;
}

const recordTone = (record: TopicRecord): Tone => (record.replayed ? "block" : "on");

export interface MovingPacket {
  readonly id: string;
  readonly hop: Hop;
  /** Share of the wire travelled, 0 to 1. */
  readonly t: number;
  readonly tone: Tone;
  /** Op and key, e.g. "u1". */
  readonly text: string;
}

const opText = (op: TopicRecord["op"], key: number) => `${op === "tombstone" ? "null" : op}${key}`;

/** Packets on the wires at `now`. Each ends when the model records its step. */
export function packetsFor(trace: Trace, timeline: Timeline, now: number): MovingPacket[] {
  const packets: MovingPacket[] = [];
  const add = (id: string, hop: Hop, end: number, travel: number, tone: Tone, text: string) => {
    const start = end - travel;
    if (now >= start && now < end) packets.push({ id, hop, t: (now - start) / travel, tone, text });
  };
  for (const [index, commit] of COMMITS.entries()) {
    const key = commit.op === "d" ? commit.id : commit.row.id;
    add(`commit-${index}`, "commit", commit.at, COMMIT_TRAVEL_MS, "on", `${commit.op}${key}`);
  }
  for (const record of trace.final.topic) {
    const tone = recordTone(record);
    const text = opText(record.op, record.key);
    if (record.op !== "tombstone") {
      const produced = record.producedAt;
      add(
        `read-${record.offset}`,
        "read",
        produced - PRODUCE_TRAVEL_MS,
        READ_TRAVEL_MS,
        tone,
        text,
      );
      add(`produce-${record.offset}`, "produce", produced, PRODUCE_TRAVEL_MS, tone, text);
    }
    const consumed = timeline.consumedAt[record.offset];
    if (consumed !== undefined)
      add(`consume-${record.offset}`, "consume", consumed, CONSUME_TRAVEL_MS, tone, text);
  }
  return packets;
}

/** Tone of each wire: the strongest tone of the packets on it. */
export function hopTones(packets: readonly MovingPacket[]): Partial<Record<Hop, Tone>> {
  const tones: Partial<Record<Hop, Tone>> = {};
  for (const packet of packets) {
    const current = tones[packet.hop];
    if (current === undefined || current === "on") tones[packet.hop] = packet.tone;
  }
  return tones;
}

/** True for a short while after Kafka Connect records an offset. */
export function flushLit(timeline: Timeline, now: number): boolean {
  return timeline.flushes.some((at) => now >= at && now < at + FLUSH_LIT_MS);
}

/** Binlog slot of a position, or the boundary after it for markers. */
const slotOf = (pos: number) => (pos - FIRST_POSITION) / POSITION_STEP;
export const boundaryAfter = (pos: number) => slotOf(pos) + 1;

/** Binlog entries as cells: op and key, amber once the connector has sent the entry twice. */
export function binlogCells(frame: Frame): LogCell[] {
  const cells: LogCell[] = [];
  for (const entry of frame.binlog) {
    const row = entry.event.after ?? entry.event.before;
    const twice = frame.topic.some((record) => record.pos === entry.pos && record.replayed);
    cells[slotOf(entry.pos)] = {
      tone: twice ? "block" : "on",
      text: `${entry.event.op}${row?.id ?? ""}`,
    };
  }
  return cells;
}

export const binlogLabels = (): string[] =>
  COMMITS.map((_, index) => String(FIRST_POSITION + index * POSITION_STEP));

/**
 * The connector's read position (in memory, gone while it is down) above the binlog and the
 * offset Kafka Connect recorded below it. A snapshot in progress has no position yet.
 */
export function binlogMarkers(
  frame: Frame,
  labels?: { readonly read?: string; readonly recorded?: string },
): LogMarker[] {
  const markers: LogMarker[] = [];
  const { position, recorded, phase } = frame.connector;
  if (position && phase !== "down" && phase !== "snapshot")
    markers.push({
      at: boundaryAfter(position.pos),
      side: "above",
      tone: "on",
      label: labels?.read,
    });
  if (recorded?.snapshotDone)
    markers.push({
      at: boundaryAfter(recorded.pos),
      side: "below",
      tone: "on",
      label: labels?.recorded,
    });
  return markers;
}

/** Topic records as cells: amber when sent twice, dashed for a tombstone, struck once skipped. */
export function topicCells(frame: Frame, timeline: Timeline): LogCell[] {
  return frame.topic.map((record) => ({
    tone: recordTone(record),
    text: record.op === "tombstone" ? undefined : record.op,
    dashed: record.op === "tombstone",
    struck: record.offset < frame.consumer.offset && timeline.skipped.has(record.offset),
    title: `${opText(record.op, record.key)} @${record.pos}`,
  }));
}

/** Product ids shown as table rows, so the table and the replica line up row by row. */
export const ROW_IDS: readonly number[] = [1, 2, 3, 4];

/** The offset.flush.interval.ms slider (model values; Kafka Connect's default is 60000). */
export const FLUSH_RANGE = { min: 500, max: 3_000, step: 500 } as const;

/** Every control combination the stage offers, for the topic-size check. */
export function allParams(): SimulationParams[] {
  const flushIntervals: number[] = [];
  for (let ms = FLUSH_RANGE.min; ms <= FLUSH_RANGE.max; ms += FLUSH_RANGE.step)
    flushIntervals.push(ms);
  return (["initial", "no_data"] as const).flatMap((snapshotMode) =>
    flushIntervals.flatMap((offsetFlushIntervalMs) =>
      [true, false].flatMap((tombstonesOnDelete) =>
        CRASH_OPTIONS.map((crashAtMs) => ({
          snapshotMode,
          offsetFlushIntervalMs,
          tombstonesOnDelete,
          crashAtMs,
        })),
      ),
    ),
  );
}
