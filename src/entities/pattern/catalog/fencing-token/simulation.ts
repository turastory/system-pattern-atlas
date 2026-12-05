/**
 * Fencing tokens as recorded runs (research/verify/fencing-token, copied to recordedRuns.ts):
 * an etcd lock with a 2 s lease whose holder A is stopped with SIGSTOP for 5 s right after its
 * check, while B takes the lock and writes. The same run against four stores: PostgreSQL without
 * a token, PostgreSQL with fenced_write(), a file store where the client checks the token
 * itself, and a key in etcd written by a txn that compares the lock key. Token sources come from
 * the same runs plus the pg-sequence and zookeeper cases.
 *
 * Thumbnail scenario (the "fenced" scene):
 * - A takes the lock with token 6 and stops; its lease ends.
 * - B takes the lock with token 7 and writes; the row keeps fence 7.
 * - A resumes and writes with token 6; the store refuses it and B's write stays.
 */
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/fencing-token/recordedRuns";

export type LockSceneId = "plain" | "fenced" | "file" | "txn";
export type SceneId = LockSceneId | "tokens";
export type Tone = "on" | "fail" | "block";

export function runRows(run: string): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === run);
}

/** The first row of `run` with this metric (and node when given). */
export function recorded(run: string, metric: string, node?: string): RecordedRow {
  const found = runRows(run).find(
    (row) => row.metric === metric && (node === undefined || row.node === node),
  );
  if (!found) throw new Error(`no recorded row ${run} ${metric} ${node ?? ""}`);
  return found;
}

/** The lease length the clients used (client.mjs LEASE_TTL_S). */
export const LEASE_MS = 2000;

/** A write on a client's lane: from the moment it starts to the moment it answered. */
export interface LockWrite {
  readonly token: string;
  readonly from: number;
  readonly at: number;
  /** What the store answered, as recorded. */
  readonly result: string;
  /** Whether the write changed the protected value. */
  readonly applied: boolean;
}

export interface LockClient {
  readonly id: "A" | "B";
  readonly acquiredAt: number;
  readonly token: string;
  readonly write: LockWrite;
  /** A's SIGSTOP window. */
  readonly stopped?: { readonly from: number; readonly to: number };
}

export interface LockScene {
  readonly id: LockSceneId;
  readonly clients: readonly [LockClient, LockClient];
  /** The store's name on its lane. */
  readonly store: string;
  readonly finalBody: string;
  /** The stored token after the run (fence column, fence file), or none when nothing keeps one. */
  readonly finalFence?: string;
  readonly endMs: number;
}

const RUN: Record<LockSceneId, string> = {
  plain: "etcd-lock/plain",
  fenced: "etcd-lock/fenced",
  file: "etcd-lock/file",
  txn: "etcd-lock/txn",
};

const STORE: Record<LockSceneId, string> = {
  plain: "PG",
  fenced: "PG",
  file: "file",
  txn: "etcd",
};

/** Results that leave the protected value unchanged. */
const REFUSED = new Set(["false", "failed", "UPDATE 0"]);

function lockClient(run: string, id: "A" | "B"): LockClient {
  const acquired = recorded(run, "acquired", id);
  const write = recorded(run, "write", id);
  const event = (value: string) =>
    runRows(run).find((row) => row.node === id && row.metric === "event" && row.value === value);
  const stoppedAt = event("stopped");
  const resumedAt = event("resumed");
  const stopped = stoppedAt && resumedAt ? { from: stoppedAt.tMs, to: resumedAt.tMs } : undefined;
  return {
    id,
    acquiredAt: acquired.tMs,
    token: acquired.value,
    write: {
      token: acquired.value,
      from: stopped ? stopped.to : recorded(run, "checked", id).tMs,
      at: write.tMs,
      result: write.value,
      applied: !REFUSED.has(write.value),
    },
    stopped,
  };
}

function lockScene(id: LockSceneId): LockScene {
  const run = RUN[id];
  const a = lockClient(run, "A");
  const fence = recorded(run, "final_fence").value;
  return {
    id,
    clients: [a, lockClient(run, "B")],
    store: STORE[id],
    finalBody: recorded(run, "final_body").value,
    finalFence: id === "plain" || id === "txn" ? undefined : fence,
    endMs: a.write.at + 400,
  };
}

export const LOCK_SCENES: Record<LockSceneId, LockScene> = {
  plain: lockScene("plain"),
  fenced: lockScene("fenced"),
  file: lockScene("file"),
  txn: lockScene("txn"),
};

/** Tokens two clients got from one source, in the order they asked. */
export interface TokenSource {
  readonly id: "etcd" | "pg" | "zk";
  /** Each grant or refusal, in order; a refused grant has no token. */
  readonly grants: readonly { readonly holder: string; readonly token?: string }[];
}

export const TOKEN_SOURCES: readonly TokenSource[] = [
  {
    id: "etcd",
    grants: (["A", "B"] as const).map((holder) => ({
      holder,
      token: recorded("etcd-lock/fenced", "acquired", holder).value,
    })),
  },
  {
    id: "pg",
    grants: runRows("pg-sequence")
      .filter((row) => row.metric === "acquire_lock")
      .map((row) => ({ holder: row.node, token: row.value === "NULL" ? undefined : row.value })),
  },
  {
    id: "zk",
    grants: runRows("zookeeper")
      .filter((row) => row.metric === "czxid")
      .map((row) => ({ holder: row.node, token: row.value })),
  },
];

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 5_600, holdMs: 2_600 } as const;

/** Run time shown at `elapsed` ms into the loop. */
export function runTimeAt(
  scene: LockScene,
  elapsed: number,
  playMs: number = SCENE_TIMING.playMs,
): number {
  return Math.min(1, elapsed / playMs) * scene.endMs;
}

/** How many token rows are shown `elapsed` ms into the tokens loop: one per grant step. */
export function grantsShown(elapsed: number, playMs: number = SCENE_TIMING.playMs): number {
  const steps = Math.max(...TOKEN_SOURCES.map((source) => source.grants.length));
  return Math.min(steps, Math.floor((elapsed / playMs) * (steps + 1)));
}

export const THUMBNAIL_SCENE: LockSceneId = "fenced";

export const THUMBNAIL_SCENARIO = {
  playMs: 4_200,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, A's write refused and B's kept. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
