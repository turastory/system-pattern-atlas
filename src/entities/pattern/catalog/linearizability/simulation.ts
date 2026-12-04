/**
 * Linearizability as histories on one register: each operation is a bar from the moment the
 * client invoked it to the moment the response arrived, and the snippet's checker decides
 * whether one order fits real time and register semantics. The first history is a model; the
 * others are recorded runs (verifiedRuns.ts) on PostgreSQL 17 and etcd 3.6.
 *
 * Thumbnail scenario (the PostgreSQL async replica run):
 * - A writes v = 1 on the primary in a transaction that also inserts 5,000 rows; the commit returns.
 * - B then reads v on the streaming replica and gets 0.
 * - The read bar turns red: it began after the write finished and still missed it.
 */
import {
  checkLinearizable,
  staleReads,
  type Operation,
} from "@/snippets/linearizability/linearizability";
import { VERIFIED, type RecordedOp } from "@/entities/pattern/catalog/linearizability/verifiedRuns";

export type OpKind = "read" | "write" | "other";

export interface TimelineOp {
  readonly id: string;
  readonly lane: string;
  /** Where it ran, shown under the bar when it differs from the lane name. */
  readonly node: string;
  readonly kind: OpKind;
  /** Value written or read; null for a failed read or a statement that isn't a register op. */
  readonly value: number | null;
  /** The statement, shortened for the stage. */
  readonly label: string;
  readonly invokedAt: number;
  readonly respondedAt: number;
  readonly failed: boolean;
}

/** A stretch of time when a lane's node was cut off or paused. */
export interface Band {
  readonly lane: string;
  readonly from: number;
  readonly to: number;
}

export interface History {
  readonly id: HistoryId;
  readonly source: "model" | "postgresql" | "etcd";
  readonly lanes: readonly string[];
  readonly initial: number;
  readonly ops: readonly TimelineOp[];
  readonly bands: readonly Band[];
  /** Time window drawn, in ms of the run. */
  readonly startMs: number;
  readonly endMs: number;
}

export type HistoryId =
  "model" | "replica" | "remoteApply" | "etcdLinearizable" | "etcdSerializable" | "serializable";

const op = (
  id: string,
  lane: string,
  node: string,
  kind: OpKind,
  value: number | null,
  label: string,
  invokedAt: number,
  respondedAt: number,
  failed = false,
): TimelineOp => ({ id, lane, node, kind, value, label, invokedAt, respondedAt, failed });

function recorded(runId: string, step: string): RecordedOp {
  const found = VERIFIED.ops.find((row) => row.runId === runId && row.step === step);
  if (!found) throw new Error(`no recorded op ${runId} ${step}`);
  return found;
}

/** A recorded statement as a bar; `kind` and `value` say what it did to the register. */
function fromRecord(
  runId: string,
  step: string,
  lane: string,
  kind: OpKind,
  value: number | null,
  label: string,
): TimelineOp {
  const row = recorded(runId, step);
  return op(
    `${runId}#${step}`,
    lane,
    row.node,
    kind,
    value,
    label,
    row.invokedMs,
    row.respondedMs,
    row.result === "error",
  );
}

export const HISTORIES: Record<HistoryId, History> = {
  /** A model run: A's write overlaps B's first read, so either value is allowed there. */
  model: {
    id: "model",
    source: "model",
    lanes: ["A", "B", "C"],
    initial: 0,
    ops: [
      op("w1", "A", "A", "write", 1, "write 1", 100, 620),
      op("r1", "B", "B", "read", 0, "read 0", 220, 420),
      op("r2", "C", "C", "read", 1, "read 1", 480, 760),
      op("r3", "B", "B", "read", 1, "read 1", 700, 940),
    ],
    bands: [],
    startMs: 0,
    endMs: 1000,
  },
  replica: {
    id: "replica",
    source: "postgresql",
    lanes: ["A", "B"],
    initial: 0,
    ops: [
      fromRecord("postgresql/async-batch", "1.write", "A", "write", 1, "UPDATE v = 1"),
      fromRecord("postgresql/async-batch", "1.read", "B", "read", 0, "SELECT v"),
    ],
    bands: [],
    startMs: 0,
    endMs: 13,
  },
  remoteApply: {
    id: "remoteApply",
    source: "postgresql",
    lanes: ["A", "B"],
    initial: 0,
    ops: [
      fromRecord("postgresql/remote-apply-batch", "1.write", "A", "write", 1, "UPDATE v = 1"),
      fromRecord("postgresql/remote-apply-batch", "1.read", "B", "read", 1, "SELECT v"),
    ],
    bands: [],
    startMs: 0,
    endMs: 23,
  },
  etcdLinearizable: {
    id: "etcdLinearizable",
    source: "etcd",
    lanes: ["e1", "e3"],
    initial: 1,
    ops: [
      fromRecord("etcd/partition", "4", "e1", "write", 2, "put x 2"),
      fromRecord("etcd/partition", "6", "e3", "read", null, "get x (l)"),
      fromRecord("etcd/partition", "7", "e1", "read", 2, "get x (l)"),
    ],
    bands: [{ lane: "e3", from: recorded("etcd/partition", "3").respondedMs, to: 4000 }],
    startMs: 560,
    endMs: 4000,
  },
  etcdSerializable: {
    id: "etcdSerializable",
    source: "etcd",
    lanes: ["e1", "e3"],
    initial: 1,
    ops: [
      fromRecord("etcd/partition", "4", "e1", "write", 2, "put x 2"),
      fromRecord("etcd/partition", "5", "e3", "read", 1, "get x (s)"),
    ],
    bands: [{ lane: "e3", from: recorded("etcd/partition", "3").respondedMs, to: 760 }],
    startMs: 640,
    endMs: 760,
  },
  serializable: {
    id: "serializable",
    source: "postgresql",
    lanes: ["T1", "T2"],
    initial: 0,
    ops: [
      fromRecord("postgresql/serializable", "1", "T2", "other", null, "BEGIN"),
      fromRecord("postgresql/serializable", "2", "T2", "other", null, "SELECT audit"),
      fromRecord("postgresql/serializable", "3", "T1", "write", 1, "UPDATE v = 1"),
      fromRecord("postgresql/serializable", "4", "T2", "read", 0, "SELECT v"),
      fromRecord("postgresql/serializable", "5", "T2", "other", null, "COMMIT"),
    ],
    bands: [],
    startMs: 0,
    endMs: 4.6,
  },
};

/** The register operations the checker sees: failed reads and other statements are left out. */
export function registerOps(history: History): { op: TimelineOp; operation: Operation }[] {
  return history.ops.flatMap((item) =>
    item.kind === "other" || item.value === null
      ? []
      : [
          {
            op: item,
            operation: {
              kind: item.kind,
              value: item.value,
              invokedAt: item.invokedAt,
              respondedAt: item.respondedAt,
            },
          },
        ],
  );
}

export interface HistoryVerdict {
  readonly linearizable: boolean;
  /** Where each op of the linearization takes effect, by op id (linearizable histories only). */
  readonly points: ReadonlyMap<string, number>;
  /** Reads that began after a write finished and missed it. */
  readonly stale: ReadonlySet<string>;
}

/**
 * The checker's verdict, plus a linearization point inside each bar for drawing: the earliest
 * time after the previous point, nudged towards the bar's middle while every later op still fits.
 */
export function verdictOf(history: History): HistoryVerdict {
  const ops = registerOps(history);
  const operations = ops.map((item) => item.operation);
  const verdict = checkLinearizable(operations, history.initial);
  const stale = new Set(staleReads(operations, history.initial).map((index) => ops[index]!.op.id));
  const points = new Map<string, number>();
  if (verdict.linearizable) {
    const ordered = verdict.order.map((index) => ops[index]!.op);
    const upper: number[] = [];
    for (let index = ordered.length - 1; index >= 0; index--)
      upper[index] = Math.min(ordered[index]!.respondedAt, upper[index + 1] ?? Infinity);
    let previous = -Infinity;
    ordered.forEach((item, index) => {
      const middle = (item.invokedAt + item.respondedAt) / 2;
      const at = Math.min(Math.max(previous, middle, item.invokedAt), upper[index]!);
      points.set(item.id, at);
      previous = at;
    });
  }
  return { linearizable: verdict.linearizable, points, stale };
}

/** How a bar looks at time `t` (ms of the run). */
export type OpPhase = "pending" | "running" | "done";

export function phaseAt(item: TimelineOp, t: number): OpPhase {
  if (t < item.invokedAt) return "pending";
  return t < item.respondedAt ? "running" : "done";
}

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 4_800, holdMs: 2_600 } as const;

/** Run time shown at `elapsed` ms into the loop. */
export function runTimeAt(history: History, elapsed: number): number {
  const share = Math.min(1, elapsed / SCENE_TIMING.playMs);
  return history.startMs + share * (history.endMs - history.startMs);
}

export const THUMBNAIL_HISTORY: HistoryId = "replica";

export const THUMBNAIL_SCENARIO = {
  playMs: 3_600,
  holdMs: 2_400,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, with the stale read marked. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
