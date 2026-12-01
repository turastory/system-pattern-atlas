import {
  inFlightAt,
  type ClientName,
  type ReadRecord,
  type ReplicaName,
  type Trace,
  type WriteRecord,
} from "@/entities/pattern/catalog/eventual-consistency/simulation";
import type { Point } from "@/shared/sim/geometry";
import type { Tone } from "@/shared/sim/palette";

/*
 * Drawing helpers shared by the detail simulation and the card thumbnail. The writer sends each
 * write to the three replicas at once; readers and the writer read R replicas in an instant, so a
 * read shows as its lanes lighting up for READ_FLASH_MS. Under the diagram, one row per client
 * plots the version each read returned against the newest acknowledged write.
 */

/** How long a read, an acknowledgement or a read repair stays lit. */
export const READ_FLASH_MS = 260;
/** The plot's time axis: long enough for every control combination (pinned in stage.test.ts). */
export const PLOT_MS = 5_000;
/** v0, v1, v2. */
export const VERSIONS = 3;

export const versionOf = (value: string): number => Number(value.slice(1)) || 0;

/** How a read compares with what came before it. */
export type ReadKind = "fresh" | "stale" | "back";

/**
 * `back`: older than a value this client already saw, or the writer missing its own write.
 * `stale`: older than the newest acknowledged write. `fresh`: neither.
 */
export function readKind(read: ReadRecord): ReadKind {
  if (read.nonMonotonic || read.missedOwnWrite) return "back";
  return read.stale ? "stale" : "fresh";
}

export const READ_TONE: Record<ReadKind, Tone> = { fresh: "on", stale: "block", back: "fail" };

/** Reads at or before `now`. */
export const readsUntil = (trace: Trace, now: number): ReadRecord[] =>
  trace.reads.filter((read) => read.at <= now);

/** Reads still lit at `now`. */
export const recentReads = (trace: Trace, now: number): ReadRecord[] =>
  trace.reads.filter((read) => read.at <= now && now - read.at < READ_FLASH_MS);

/** Stale reads and reads that went back, so far. */
export function anomaliesUntil(
  trace: Trace,
  now: number,
): { readonly reads: number; readonly stale: number; readonly back: number } {
  const reads = readsUntil(trace, now);
  return {
    reads: reads.length,
    stale: reads.filter((read) => read.stale).length,
    back: reads.filter((read) => readKind(read) === "back").length,
  };
}

/** The writer's newest acknowledged write and the write still waiting for its W replicas. */
export function writerView(
  trace: Trace,
  now: number,
): {
  readonly acked: WriteRecord | null;
  readonly pending: { readonly write: WriteRecord; readonly applied: number } | null;
  readonly ackLit: boolean;
} {
  let acked: WriteRecord | null = null;
  let pending: { write: WriteRecord; applied: number } | null = null;
  let ackLit = false;
  for (const write of trace.writes) {
    if (write.ackAt <= now) {
      acked = write;
      if (now - write.ackAt < READ_FLASH_MS) ackLit = true;
    } else if (write.startAt <= now) {
      pending = { write, applied: write.applyAt.filter((at) => at <= now).length };
    }
  }
  return { acked, pending, ackLit };
}

/** Replicas a read repair wrote to in the last READ_FLASH_MS. */
export function repairedRecently(trace: Trace, now: number): ReadonlySet<ReplicaName> {
  return new Set(recentReads(trace, now).flatMap((read) => read.repaired));
}

/** Replication messages on the wires at `now`, with the share of the way travelled. */
export function messagesAt(
  trace: Trace,
  now: number,
): readonly { readonly id: string; readonly to: ReplicaName; readonly t: number }[] {
  return inFlightAt(trace, now).map((message) => ({
    id: `${message.value}-${message.to}`,
    to: message.to,
    t: (now - message.sentAt) / (message.arrivesAt - message.sentAt),
  }));
}

/**
 * Tone of each wire at `now`: a write lane carries replication messages (ink) and lights in the
 * read's tone when the writer reads that replica; a read lane lights when its reader reads it.
 */
export function laneTones(
  trace: Trace,
  now: number,
): {
  readonly write: Record<ReplicaName, Tone>;
  readonly read: Record<"A" | "B", Record<ReplicaName, Tone>>;
} {
  const idle = (): Record<ReplicaName, Tone> => ({ r1: "idle", r2: "idle", r3: "idle" });
  const write = idle();
  const read = { A: idle(), B: idle() };
  for (const message of messagesAt(trace, now)) write[message.to] = "on";
  for (const entry of recentReads(trace, now)) {
    const target = entry.client === "writer" ? write : read[entry.client as "A" | "B"];
    for (const replica of entry.contacted) target[replica] = READ_TONE[readKind(entry)];
  }
  return { write, read };
}

/** Version the newest write started so far, for colouring replicas that already hold it. */
export function newestStarted(trace: Trace, now: number): number {
  return Math.max(0, ...trace.writes.filter((w) => w.startAt <= now).map((w) => w.timestamp));
}

/* ---------- The version plot ---------- */

export interface PlotRow {
  /** Left end of the time axis and its width. */
  readonly x: number;
  readonly w: number;
  /** y of v0 (bottom) and the step between versions (upwards). */
  readonly base: number;
  readonly step: number;
  /** Time at the right end of the axis. */
  readonly spanMs: number;
}

export const plotX = (row: PlotRow, ms: number): number =>
  row.x + (Math.min(ms, row.spanMs) / row.spanMs) * row.w;
export const plotY = (row: PlotRow, version: number): number => row.base - version * row.step;

/** Staircase of the newest acknowledged write from 0 to `now`. */
export function ackedSteps(trace: Trace, row: PlotRow, now: number): Point[] {
  const points: Point[] = [[plotX(row, 0), plotY(row, 0)]];
  let version = 0;
  for (const write of trace.writes) {
    if (write.ackAt > now) break;
    const x = plotX(row, write.ackAt);
    points.push([x, plotY(row, version)], [x, plotY(row, write.timestamp)]);
    version = write.timestamp;
  }
  points.push([plotX(row, now), plotY(row, version)]);
  return points;
}

/** Staircase through one client's reads, holding each value until the next read or `now`. */
export function readSteps(reads: readonly ReadRecord[], row: PlotRow, now: number): Point[] {
  const points: Point[] = [];
  for (const read of reads) {
    const x = plotX(row, read.at);
    const previous = points.at(-1);
    if (previous) points.push([x, previous[1]]);
    points.push([x, plotY(row, read.timestamp)]);
  }
  const last = points.at(-1);
  if (last) points.push([plotX(row, now), last[1]]);
  return points;
}

/** One client's reads up to `now`. */
export const clientReads = (trace: Trace, client: ClientName, now: number): ReadRecord[] =>
  trace.reads.filter((read) => read.client === client && read.at <= now);
