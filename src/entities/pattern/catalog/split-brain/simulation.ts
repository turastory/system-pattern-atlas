/**
 * Split brain as recorded runs: Redis Sentinel with the old master cut off together with its
 * client (with and without min-replicas-to-write), a 3-member etcd cluster with its leader cut
 * off, and a lease lock whose holder is stopped with SIGSTOP (without and with a fencing check
 * in PostgreSQL). Every time and value comes from recordedRuns.ts, which copies
 * research/verify/split-brain (redis:7.4.12, etcd 3.6.6, postgres:17.12). Member names are the
 * containers' (sb-r1, sb-e1) without the prefix.
 *
 * Thumbnail scenario (the "split" scene, Redis without min-replicas-to-write):
 * - The master r1 and its client c1 are cut off from the other two boxes.
 * - About 2.7 s later the Sentinels promote r3; c2 writes there while c1 keeps writing to r1.
 * - The viewer sees two masters taking writes at the same time.
 */
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/split-brain/recordedRuns";

export type Tone = "on" | "fail" | "block";

/** A request with a visible duration, e.g. a fenced UPDATE. */
export interface TimelineOp {
  readonly id: string;
  readonly lane: string;
  readonly label: string;
  readonly from: number;
  readonly to: number;
  readonly tone: Tone;
  /** What came back, shown after the label once it answered. */
  readonly result: string;
}

export type BandKind = "master" | "replica" | "leader" | "lease" | "noLeader" | "cut" | "stopped";

export interface Band {
  readonly lane: string;
  readonly from: number;
  readonly to: number;
  readonly kind: BandKind;
}

/** One write: a tick on the lane it went to, ink when acknowledged, red when refused. */
export interface Tick {
  readonly lane: string;
  readonly at: number;
  readonly tone: Tone;
  /**
   * Text above the tick, for the few ticks that carry one: the first refusal of a client
   * (its recorded error), a token handed out, or the body a write left in the store.
   */
  readonly label?: string;
}

/** A reading shown under the axis once the run reaches it. */
export interface Mark {
  readonly at: number;
  readonly id: MarkId;
  readonly values: readonly string[];
  readonly tone: Tone;
}

export type MarkId = "c1Kept" | "c2Kept" | "aKept" | "bKept" | "final";
export type SceneId = "split" | "merge" | "minReplicas" | "quorum" | "lease" | "fence";

export interface TimelineScene {
  readonly id: SceneId;
  readonly lanes: readonly { readonly id: string; readonly label: string }[];
  readonly ops: readonly TimelineOp[];
  readonly bands: readonly Band[];
  readonly ticks: readonly Tick[];
  readonly marks: readonly Mark[];
  readonly startMs: number;
  readonly endMs: number;
  /** From this moment the writes on `lane` are gone: drawn struck out. */
  readonly lost?: { readonly lane: string; readonly at: number };
  /** Where the cut heals, drawn as a line across the lanes. */
  readonly healAt?: number;
}

const short = (node: string) => node.replace("sb-", "");

export function runRows(run: string): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === run);
}

/** The first row of `run` with this metric (and value or node when given). */
export function recorded(
  run: string,
  metric: string,
  match: { readonly value?: string; readonly node?: string } = {},
): RecordedRow {
  const found = runRows(run).find(
    (row) =>
      row.metric === metric &&
      (match.value === undefined || row.value === match.value) &&
      (match.node === undefined || row.node === match.node),
  );
  if (!found) throw new Error(`no recorded row ${run} ${metric} ${JSON.stringify(match)}`);
  return found;
}

const event = (run: string, value: string) => recorded(run, "event", { value }).tMs;

/** Short form of a refusal: the Redis error code, or the client timeout as recorded. */
export function refusal(value: string): string {
  return value.split(" ")[0] === "NOREPLICAS" ? "NOREPLICAS" : value;
}

/** Writes by `client`, as ticks on `lane`; the first refusal carries its error. */
function writes(run: string, client: string, lane: string): Tick[] {
  let labelled = false;
  return runRows(run)
    .filter((row) => row.metric === "write" && row.node === client)
    .map((row): Tick => {
      if (row.value === "OK") return { lane, at: row.tMs, tone: "on" };
      const label = labelled ? undefined : refusal(row.value);
      labelled = true;
      return { lane, at: row.tMs, tone: "fail", label };
    });
}

/** The replica the Sentinels promoted, and when it first reported role:master. */
export function promoted(run: string) {
  const row = runRows(run).find(
    (item) => item.metric === "role" && item.node !== "sb-r1" && item.value === "master",
  );
  if (!row) throw new Error(`no promotion in ${run}`);
  return { node: row.node, at: row.tMs };
}

/** When sb-r1 first reported being a replica after the heal. */
export function demotedAt(run: string): number {
  const row = runRows(run).find(
    (item) => item.metric === "role" && item.node === "sb-r1" && item.value.startsWith("replica"),
  );
  if (!row) throw new Error(`sb-r1 never became a replica in ${run}`);
  return row.tMs;
}

const count = (run: string, metric: string, node: string) => recorded(run, metric, { node }).value;

function redisScene(run: string, id: SceneId, endMs: number): TimelineScene {
  const cut = event(run, "cut off");
  const healed = event(run, "healed");
  const { node: newMaster, at: promotedAt } = promoted(run);
  const demoted = demotedAt(run);
  const showsMerge = endMs > demoted;
  return {
    id,
    lanes: [
      { id: "old", label: short("sb-r1") },
      { id: "new", label: short(newMaster) },
    ],
    ops: [],
    bands: [
      { lane: "old", from: 0, to: Math.min(demoted, endMs), kind: "master" },
      { lane: "old", from: cut, to: Math.min(healed, endMs), kind: "cut" },
      ...(showsMerge ? [{ lane: "old", from: demoted, to: endMs, kind: "replica" as const }] : []),
      { lane: "new", from: promotedAt, to: endMs, kind: "master" },
    ],
    ticks: [...writes(run, "c1", "old"), ...writes(run, "c2", "new")],
    marks: showsMerge
      ? [
          {
            at: demoted,
            id: "c1Kept",
            values: [count(run, "acked_writes", "c1"), count(run, "c1_keys_present", newMaster)],
            tone: "fail",
          },
          {
            at: demoted,
            id: "c2Kept",
            values: [count(run, "acked_writes", "c2"), count(run, "c2_keys_present", newMaster)],
            tone: "on",
          },
        ]
      : [],
    startMs: 0,
    endMs,
    lost: showsMerge ? { lane: "old", at: demoted } : undefined,
    healAt: healed,
  };
}

/** Leader each member reported, polled about every 100 ms. */
function statusAt(run: string, node: string, prefix: string): number {
  const row = runRows(run).find(
    (item) => item.metric === "status" && item.node === node && item.value.startsWith(prefix),
  );
  if (!row) throw new Error(`no status ${run} ${node} ${prefix}`);
  return row.tMs;
}

function quorum(): TimelineScene {
  const run = "etcd-quorum";
  const leader = recorded(run, "role", { value: "leader" }).node;
  const followers = ["sb-e1", "sb-e2", "sb-e3"].filter((node) => node !== leader);
  const healed = event(run, "healed");
  const endMs = healed + 500;
  const stepDown = statusAt(run, leader, "none");
  const newLeader = runRows(run).find(
    (row) =>
      row.metric === "status" &&
      row.node !== leader &&
      !row.value.startsWith(leader) &&
      !row.value.startsWith("none"),
  )!;
  const followerLost = runRows(run).find(
    (row) => row.metric === "status" && row.node !== leader && row.value.startsWith("none"),
  )!.tMs;
  return {
    id: "quorum",
    lanes: [
      { id: "old", label: short(leader) },
      { id: "majority", label: followers.map(short).join(", ") },
    ],
    ops: [],
    bands: [
      { lane: "old", from: 0, to: stepDown, kind: "leader" },
      { lane: "old", from: event(run, "cut off"), to: healed, kind: "cut" },
      { lane: "majority", from: followerLost, to: newLeader.tMs, kind: "noLeader" },
      { lane: "majority", from: newLeader.tMs, to: endMs, kind: "leader" },
    ],
    ticks: [...writes(run, "a", "old"), ...writes(run, "b", "majority")],
    marks: [
      {
        at: healed,
        id: "aKept",
        values: [count(run, "acked_writes", "a"), count(run, "a_keys_present", followers[0]!)],
        tone: "on",
      },
      {
        at: healed,
        id: "bKept",
        values: [count(run, "acked_writes", "b"), count(run, "b_keys_present", followers[0]!)],
        tone: "on",
      },
    ],
    startMs: 0,
    endMs,
    healAt: healed,
  };
}

/** The lease length the clients used (client.mjs LEASE_TTL_S). */
export const LEASE_MS = 2000;

/** The "write" row of a client: when its UPDATE returned, what it said and with which token. */
export function lockWrite(run: string, client: "A" | "B") {
  const row = recorded(run, "write", { node: client });
  const token = recorded(run, "acquired", { node: client }).value;
  return { at: row.tMs, result: row.value, token };
}

function lockScene(run: "fencing/nofence" | "fencing/fence", id: SceneId): TimelineScene {
  const aAcquired = recorded(run, "acquired", { node: "A" }).tMs;
  const bAcquired = recorded(run, "acquired", { node: "B" }).tMs;
  const stopped = event(run, "stopped");
  const resumed = event(run, "resumed");
  const a = lockWrite(run, "A");
  const b = lockWrite(run, "B");
  const { value: finalBody, tMs: finalAt } = recorded(run, "final_body");
  const endMs = a.at + 450;
  const aApplied = a.result === "UPDATE 1";
  return {
    id,
    lanes: [
      { id: "A", label: "A" },
      { id: "B", label: "B" },
      { id: "store", label: "PG" },
    ],
    ops: [
      {
        id: `${run}#B`,
        lane: "B",
        label: `token ${b.token}`,
        from: bAcquired,
        to: b.at,
        tone: "on",
        result: b.result,
      },
      {
        id: `${run}#A`,
        lane: "A",
        label: `token ${a.token}`,
        from: resumed,
        to: a.at,
        tone: aApplied ? "fail" : "block",
        result: a.result,
      },
    ],
    bands: [
      { lane: "A", from: aAcquired, to: aAcquired + LEASE_MS, kind: "lease" },
      { lane: "A", from: stopped, to: resumed, kind: "stopped" },
      { lane: "B", from: bAcquired, to: endMs, kind: "lease" },
    ],
    ticks: [
      { lane: "A", at: aAcquired, tone: "on" },
      { lane: "store", at: b.at, tone: "on", label: "B" },
      ...(aApplied ? [{ lane: "store", at: a.at, tone: "fail" as const, label: "A" }] : []),
    ],
    marks: [
      {
        at: finalAt,
        id: "final",
        values: [finalBody, recorded(run, "final_fence").value],
        tone: finalBody === "A" ? "fail" : "on",
      },
    ],
    startMs: 0,
    endMs,
  };
}

export const SCENES: Record<SceneId, TimelineScene> = {
  split: redisScene("redis-unguarded", "split", event("redis-unguarded", "healed") + 300),
  merge: redisScene(
    "redis-unguarded",
    "merge",
    event("redis-unguarded", "rejoined as replica") + 1200,
  ),
  minReplicas: redisScene(
    "redis-min-replicas",
    "minReplicas",
    event("redis-min-replicas", "rejoined as replica") + 1200,
  ),
  quorum: quorum(),
  lease: lockScene("fencing/nofence", "lease"),
  fence: lockScene("fencing/fence", "fence"),
};

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 5_600, holdMs: 2_600 } as const;

/** Run time shown at `elapsed` ms into the loop. */
export function runTimeAt(
  scene: TimelineScene,
  elapsed: number,
  playMs: number = SCENE_TIMING.playMs,
): number {
  const share = Math.min(1, elapsed / playMs);
  return scene.startMs + share * (scene.endMs - scene.startMs);
}

export type OpPhase = "pending" | "running" | "done";

export function phaseAt(item: TimelineOp, at: number): OpPhase {
  if (at < item.from) return "pending";
  return at < item.to ? "running" : "done";
}

export const THUMBNAIL_SCENE: SceneId = "split";

export const THUMBNAIL_SCENARIO = {
  playMs: 4_200,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, two masters with writes on both. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
