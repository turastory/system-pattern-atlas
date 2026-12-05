/**
 * Semisynchronous replication as recorded runs: each scene is a timeline of what the client
 * sent and got back, what happened to the replicas (paused, cut off) and to the source (killed),
 * or a bar chart of measured commit times. Every number comes from recordedRuns.ts, which copies
 * research/verify/semi-sync-replication (mysql:8.4.13, postgres:17.12). The snippet's `commit`
 * rule is checked against the same runs in simulation.test.ts.
 *
 * Thumbnail scenario (the MySQL timeout run):
 * - Both replicas are paused; commit 1 waits for an ack until rpl_semi_sync_source_timeout (2 s).
 * - The source falls back to asynchronous replication; commits 2 to 4 return in milliseconds.
 * - The viewer sees one long amber commit, then short ones under an "async" band.
 */
import {
  RECORDED,
  type RecordedRow,
} from "@/entities/pattern/catalog/semi-sync-replication/recordedRuns";

export type OpTone = "on" | "fail" | "block";

/** A client statement from the moment it was sent to the moment the answer arrived. */
export interface TimelineOp {
  readonly id: string;
  readonly lane: LaneId;
  readonly label: string;
  readonly from: number;
  readonly to: number;
  /** How the bar looks once it answered. */
  readonly tone: OpTone;
  /** Result text after the label once it answered, a COPY.result key. */
  readonly result?: ResultId;
}

export type BandKind = "paused" | "cut" | "killed" | "async";

/** A stretch of time when a node was paused, cut off or dead, or the source ran async. */
export interface Band {
  readonly lane: LaneId;
  readonly from: number;
  readonly to: number;
  readonly kind: BandKind;
}

/** Something read at one moment, e.g. how many acknowledged rows a replica has. */
export interface Mark {
  readonly lane: LaneId;
  readonly at: number;
  readonly id: MarkId;
  readonly value: string;
  readonly tone: OpTone;
}

export type LaneId = "app" | "A" | "B" | "source" | "replicas" | "s1";

export type ResultId = "ok" | "lost" | "visible";

export type MarkId = "ackedRows" | "unackedRow" | "afterRestart";

export interface TimelineScene {
  readonly kind: "timeline";
  readonly id: TimelineId;
  readonly lanes: readonly LaneId[];
  readonly ops: readonly TimelineOp[];
  readonly bands: readonly Band[];
  readonly marks: readonly Mark[];
  readonly startMs: number;
  readonly endMs: number;
}

export interface Bar {
  readonly label: string;
  readonly medianMs: number;
  /** Whether this setting waits for a replica. */
  readonly waits: boolean;
}

export interface BarsScene {
  readonly kind: "bars";
  readonly id: BarsId;
  readonly bars: readonly Bar[];
}

export type TimelineId = "asyncCut" | "afterSyncCut" | "afterCommit" | "timeout" | "pgHang";
export type BarsId = "mysqlDelayed" | "pgDelayed";
export type SceneId = TimelineId | BarsId;
export type Scene = TimelineScene | BarsScene;

/** The recorded row of `run` with this metric (and value or node when given). */
export function recorded(
  run: string,
  metric: string,
  match: { readonly value?: string; readonly node?: string } = {},
): RecordedRow {
  const found = RECORDED.rows.find(
    (row) =>
      row.run === run &&
      row.metric === metric &&
      (match.value === undefined || row.value === match.value) &&
      (match.node === undefined || row.node === match.node),
  );
  if (!found) throw new Error(`no recorded row ${run} ${metric} ${JSON.stringify(match)}`);
  return found;
}

const t = (run: string, metric: string, value?: string, node?: string) =>
  recorded(run, metric, { value, node }).tMs;

/** One client statement: its "invoke" and "respond" rows. */
function op(
  run: string,
  invoke: string,
  lane: LaneId,
  label: string,
  tone: OpTone,
  result?: ResultId,
): TimelineOp {
  const rows = RECORDED.rows.filter((row) => row.run === run);
  const start = rows.findIndex((row) => row.metric === "invoke" && row.value === invoke);
  const answer = rows.slice(start).find((row) => row.metric === "respond");
  if (start < 0 || !answer) throw new Error(`no recorded op ${run} ${invoke}`);
  return {
    id: `${run}#${invoke}`,
    lane,
    label,
    from: rows[start]!.tMs,
    to: answer.tMs,
    tone,
    result,
  };
}

const ASYNC_CUT = "mysql/failover/async-cut";
const AFTER_SYNC_CUT = "mysql/failover/after-sync-cut";
const AFTER_COMMIT = "mysql/visibility/AFTER_COMMIT";
const TIMEOUT = "mysql/timeout";
const PG_HANG = "postgresql/hang";

function asyncCut(): TimelineScene {
  const cut = t(ASYNC_CUT, "event", "cut off the network");
  const kill = t(ASYNC_CUT, "event", "docker kill (SIGKILL)");
  const first = op(ASYNC_CUT, "commit 1", "app", "", "on");
  const last = op(ASYNC_CUT, "commit 5", "app", "", "on");
  const present = recorded(ASYNC_CUT, "acked_rows_present", { node: "ss-my1" });
  const endMs = kill + 110;
  return {
    kind: "timeline",
    id: "asyncCut",
    lanes: ["app", "source", "replicas"],
    ops: [{ ...first, id: "commits", label: "COMMIT x5", to: last.to, result: "ok" }],
    bands: [
      { lane: "replicas", from: cut, to: endMs, kind: "cut" },
      { lane: "source", from: kill, to: endMs, kind: "killed" },
    ],
    marks: [
      { lane: "replicas", at: kill + 8, id: "ackedRows", value: present.value, tone: "fail" },
    ],
    startMs: cut - 20,
    endMs,
  };
}

function afterSyncCut(): TimelineScene {
  const cut = t(AFTER_SYNC_CUT, "event", "cut off the network");
  const kill = t(AFTER_SYNC_CUT, "event", "docker kill (SIGKILL)");
  const write = op(AFTER_SYNC_CUT, "commit 1", "app", "COMMIT", "fail", "lost");
  const endMs = kill + 420;
  return {
    kind: "timeline",
    id: "afterSyncCut",
    lanes: ["app", "source", "replicas"],
    ops: [write],
    bands: [
      { lane: "replicas", from: cut, to: endMs, kind: "cut" },
      { lane: "source", from: kill, to: endMs, kind: "killed" },
    ],
    marks: [
      {
        lane: "replicas",
        at: kill + 20,
        id: "unackedRow",
        value: recorded(AFTER_SYNC_CUT, "row_present", { node: "ss-my1" }).value,
        tone: "on",
      },
      {
        lane: "source",
        at: kill + 20,
        id: "afterRestart",
        value: recorded(AFTER_SYNC_CUT, "rows_after_restart").value,
        tone: "block",
      },
    ],
    startMs: cut - 60,
    endMs,
  };
}

function afterCommit(): TimelineScene {
  const paused = t(AFTER_COMMIT, "event", "paused");
  const unpaused = t(AFTER_COMMIT, "event", "unpaused");
  // B's read has no "respond" row: it answered with "read_on_source".
  const read = recorded(AFTER_COMMIT, "read_on_source");
  return {
    kind: "timeline",
    id: "afterCommit",
    lanes: ["A", "B", "replicas"],
    ops: [
      op(AFTER_COMMIT, "INSERT id 9001", "A", "INSERT", "on", "ok"),
      {
        id: `${AFTER_COMMIT}#SELECT`,
        lane: "B",
        label: "SELECT",
        from: t(AFTER_COMMIT, "invoke", "SELECT id 9001"),
        to: read.tMs,
        tone: read.value === "visible" ? "fail" : "on",
        result: "visible",
      },
    ],
    bands: [{ lane: "replicas", from: paused, to: unpaused, kind: "paused" }],
    marks: [],
    startMs: 0,
    endMs: unpaused + 160,
  };
}

function timeout(): TimelineScene {
  const paused = t(TIMEOUT, "event", "paused");
  const unpaused = t(TIMEOUT, "event", "unpaused");
  const backOn = t(TIMEOUT, "event", "Rpl_semi_sync_source_status ON");
  const first = op(TIMEOUT, "commit 1", "app", "COMMIT 1", "block", "ok");
  return {
    kind: "timeline",
    id: "timeout",
    lanes: ["app", "source", "replicas"],
    ops: [
      first,
      op(TIMEOUT, "commit 2", "app", "2", "on"),
      op(TIMEOUT, "commit 3", "app", "3", "on"),
      op(TIMEOUT, "commit 4", "app", "4", "on"),
    ],
    bands: [
      { lane: "replicas", from: paused, to: unpaused, kind: "paused" },
      { lane: "source", from: first.to, to: backOn, kind: "async" },
    ],
    marks: [],
    startMs: 0,
    endMs: backOn + 240,
  };
}

/** The wait_event of the stuck commit, without its type: "SyncRep". */
function waitEvent(): string {
  return recorded(PG_HANG, "wait_event", { value: "IPC/SyncRep" }).value.split("/")[1]!;
}

function pgHang(): TimelineScene {
  const paused = t(PG_HANG, "event", "paused");
  const unpaused = t(PG_HANG, "event", "unpaused");
  return {
    kind: "timeline",
    id: "pgHang",
    lanes: ["A", "s1"],
    // The commit's wait_event, read 1 s in, was IPC/SyncRep.
    ops: [op(PG_HANG, "INSERT id 9001", "A", `COMMIT (${waitEvent()})`, "block", "ok")],
    bands: [{ lane: "s1", from: paused, to: unpaused, kind: "paused" }],
    marks: [],
    startMs: 0,
    endMs: unpaused + 300,
  };
}

const median = (run: string) => Number(recorded(run, "median_ms").value);

function mysqlDelayed(): BarsScene {
  return {
    kind: "bars",
    id: "mysqlDelayed",
    bars: [
      { label: "async", medianMs: median("mysql/latency-delayed/async"), waits: false },
      {
        label: "count = 1",
        medianMs: median("mysql/latency-delayed/semisync-count-1"),
        waits: true,
      },
      {
        label: "count = 2",
        medianMs: median("mysql/latency-delayed/semisync-count-2"),
        waits: true,
      },
    ],
  };
}

function pgDelayed(): BarsScene {
  return {
    kind: "bars",
    id: "pgDelayed",
    bars: [
      { label: "async", medianMs: median("postgresql/latency-delayed/async"), waits: false },
      {
        label: "remote_write",
        medianMs: median("postgresql/latency-delayed/remote_write"),
        waits: true,
      },
      { label: "on", medianMs: median("postgresql/latency-delayed/on"), waits: true },
      {
        label: "remote_apply",
        medianMs: median("postgresql/latency-delayed/remote_apply"),
        waits: true,
      },
    ],
  };
}

export const SCENES: Record<SceneId, Scene> = {
  asyncCut: asyncCut(),
  afterSyncCut: afterSyncCut(),
  afterCommit: afterCommit(),
  timeout: timeout(),
  mysqlDelayed: mysqlDelayed(),
  pgDelayed: pgDelayed(),
  pgHang: pgHang(),
};

export function timelineOf(id: TimelineId): TimelineScene {
  return SCENES[id] as TimelineScene;
}

/** How a bar looks at run time `at`. */
export type OpPhase = "pending" | "running" | "done";

export function phaseAt(item: TimelineOp, at: number): OpPhase {
  if (at < item.from) return "pending";
  return at < item.to ? "running" : "done";
}

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 5_200, holdMs: 2_800 } as const;

/** Run time shown at `elapsed` ms into the loop. */
export function runTimeAt(
  scene: TimelineScene,
  elapsed: number,
  playMs: number = SCENE_TIMING.playMs,
) {
  const share = Math.min(1, elapsed / playMs);
  return scene.startMs + share * (scene.endMs - scene.startMs);
}

/** Share of each bar drawn at `elapsed` ms into the loop: bars grow together. */
export function barShareAt(elapsed: number): number {
  return Math.min(1, elapsed / (SCENE_TIMING.playMs * 0.6));
}

export const THUMBNAIL_SCENE: TimelineId = "timeout";

export const THUMBNAIL_SCENARIO = {
  playMs: 4_000,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, with the async band and the short commits. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
