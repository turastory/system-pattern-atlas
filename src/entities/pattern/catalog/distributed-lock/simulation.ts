/**
 * Distributed locks as recorded runs (research/verify/distributed-lock, copied to
 * recordedRuns.ts). Local runs on one machine with redis:7.4 (7.4.12) and etcd 3.6.6 in Docker:
 * - nx: SET job NX with no expiry; A is killed, B keeps getting nil.
 * - del, lua: SET NX PX 2000; A is stopped for 3 s, B takes the expired lock, A releases with a
 *   plain DEL (deleting B's lock, so C gets in) or with release.lua (which returns 0).
 * - failover: the replica is cut off, A locks on the primary, the primary dies, the replica is
 *   promoted and B locks on it.
 * - redlock: five instances with r5 paused; A gets 4/5 and is stopped for 3 s, B gets 4/5 and
 *   writes, A resumes and overwrites B's write.
 * - fenced: an etcd lock whose create revision is the token; the store refuses A's older token.
 *
 * Thumbnail scenario (the "lua" run, lanes A, B and the Redis key):
 * - A holds job with a 2 s TTL and stops.
 * - The key expires and B takes it; A still believes it holds the lock.
 * - The overlap where both believe they hold it turns red.
 */
import {
  RECORDED,
  type RecordedRow,
} from "@/entities/pattern/catalog/distributed-lock/recordedRuns";

export type SceneId = "nx" | "del" | "lua" | "failover" | "redlock" | "fenced";
export type ClientId = "A" | "B" | "C";
export type ServerId = "redis" | "primary" | "replica" | "store";
export type LaneId = ClientId | ServerId;
export type MarkTone = "on" | "fail" | "block" | "probe";

export function runRows(run: string): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === run);
}

/** The first row of `run` with this metric (and node when given). */
export function recorded(run: string, metric: string, node?: string, value?: string): RecordedRow {
  const found = runRows(run).find(
    (row) =>
      row.metric === metric &&
      (node === undefined || row.node === node) &&
      (value === undefined || row.value === value),
  );
  if (!found) throw new Error(`no recorded row ${run} ${metric} ${node ?? ""} ${value ?? ""}`);
  return found;
}

/** The TTL of the lock key in the del, lua and redlock runs (client.mjs TTL_MS). */
export const TTL_MS = 2000;

/** A time range on a lane. */
export interface Span {
  readonly lane: LaneId;
  readonly from: number;
  readonly to: number;
  /**
   * hold: the client believes it holds the lock (from its OK to its release or the end; in the
   * fenced run, to its write, since B's release was not recorded).
   * stopped: SIGSTOP. down: killed, or cut off the network. key: who owns the lock key on a
   * server, or the fence the store keeps.
   */
  readonly kind: "hold" | "stopped" | "down" | "key";
  /** Text inside a key span (owner, votes, fence), or a word id for down spans. */
  readonly label?: string;
  /** A key span whose owner is gone: the lock outlives its holder. */
  readonly stale?: boolean;
}

/** A point on a lane: a reply, a write, a release. `text` is shown as recorded. */
export interface Mark {
  readonly lane: LaneId;
  readonly at: number;
  readonly text: string;
  readonly tone: MarkTone;
  /** Draw only the tick, no text (repeated replies). */
  readonly quiet?: boolean;
}

export interface LockRun {
  readonly id: SceneId;
  readonly run: string;
  readonly lanes: readonly LaneId[];
  readonly spans: readonly Span[];
  readonly marks: readonly Mark[];
  readonly endMs: number;
  /** Whether the run ends well (lock or store held) or badly (two holders acted). */
  readonly outcome: "safe" | "unsafe";
}

const RUN: Record<SceneId, string> = {
  nx: "redis/nx",
  del: "redis/del",
  lua: "redis/lua",
  failover: "redis/failover",
  redlock: "redis/redlock",
  fenced: "etcd/fenced",
};

const t = (row: RecordedRow) => row.tMs;

/** Owner of a key row: a client id, or none. Redlock rows count only a majority of 5. */
export function keyOwner(value: string): { owner: string; label: string } {
  if (!value.includes("/")) return { owner: value || "none", label: value || "none" };
  for (const part of value.split(", ")) {
    const [name = "", votes = "0/5"] = part.split(" ");
    const [got = 0, of = 5] = votes.split("/").map(Number);
    if (name !== "none" && got >= Math.floor(of / 2) + 1) return { owner: name, label: votes };
  }
  return { owner: "none", label: "none" };
}

/** Key spans on `lane` from the run's key rows (on `node`), each lasting until the next row. */
function keySpans(run: string, node: string, lane: ServerId, endMs: number): Span[] {
  const rows = runRows(run).filter((row) => row.metric === "key" && row.node === node);
  const spans: Span[] = [];
  let open: { owner: string; label: string; from: number } | undefined;
  const close = (at: number) => {
    if (open && open.owner !== "none")
      spans.push({ lane, from: open.from, to: at, kind: "key", label: open.label });
  };
  for (const row of rows) {
    const { owner, label } = keyOwner(row.value);
    if (open?.owner === owner) continue;
    close(t(row));
    open = { owner, label: label === owner ? owner : `${owner} ${label}`, from: t(row) };
  }
  close(endMs);
  return spans;
}

function stopSpan(run: string, client: ClientId): Span {
  return {
    lane: client,
    from: t(recorded(run, "event", client, "stopped")),
    to: t(recorded(run, "event", client, "resumed")),
    kind: "stopped",
  };
}

function hold(lane: ClientId, from: number, to: number): Span {
  return { lane, from, to, kind: "hold" };
}

function nxRun(): LockRun {
  const run = RUN.nx;
  const endMs = t(recorded(run, "final_pttl")) + 200;
  const killed = t(recorded(run, "event", "A", "killed"));
  const keyFrom = t(recorded(run, "key", "redis", "A"));
  const sets = runRows(run).filter((row) => row.node === "B" && row.metric === "set");
  return {
    id: "nx",
    run,
    lanes: ["A", "B", "redis"],
    spans: [
      hold("A", t(recorded(run, "set", "A", "OK")), killed),
      { lane: "A", from: killed, to: endMs, kind: "down", label: "killed" },
      { lane: "redis", from: keyFrom, to: killed, kind: "key", label: "A" },
      { lane: "redis", from: killed, to: endMs, kind: "key", label: "A", stale: true },
    ],
    marks: [
      { lane: "A", at: t(recorded(run, "set", "A")), text: "OK", tone: "on" },
      ...sets.map((row, index) => ({
        lane: "B" as const,
        at: t(row),
        text: index === sets.length - 1 ? `nil x${sets.length}` : row.value,
        tone: "block" as const,
        quiet: index !== sets.length - 1,
      })),
      {
        lane: "redis",
        at: t(recorded(run, "final_pttl")),
        text: `PTTL ${recorded(run, "final_pttl").value}`,
        tone: "fail",
      },
    ],
    endMs,
    outcome: "unsafe",
  };
}

/** The del and lua runs: A stopped past the TTL, then its release; B and C after it. */
function releaseRun(id: "del" | "lua"): LockRun {
  const run = RUN[id];
  const rows = runRows(run);
  const endMs = Math.max(...rows.map(t)) + 250;
  const clients = ["A", "B", "C"] as const;
  const spans: Span[] = [];
  const marks: Mark[] = [];
  for (const client of clients) {
    const acquired = recorded(run, "acquired", client);
    const released = recorded(run, "release", client);
    spans.push(hold(client, t(acquired), t(released)));
    const deletedOther = client === "A" && released.value === "1";
    marks.push({
      lane: client,
      at: t(released),
      text: client === "A" && id === "del" ? `DEL ${released.value}` : released.value,
      tone: deletedOther ? "fail" : released.value === "0" ? "block" : "on",
    });
  }
  spans.push(stopSpan(run, "A"), ...keySpans(run, "redis", "redis", endMs));
  return {
    id,
    run,
    lanes: [...clients, "redis"],
    spans,
    marks,
    endMs,
    outcome: id === "del" ? "unsafe" : "safe",
  };
}

function failoverRun(): LockRun {
  const run = RUN.failover;
  const endMs = t(recorded(run, "end", "all"));
  const killed = t(recorded(run, "event", "primary", "killed"));
  const promoted = t(recorded(run, "event", "replica", "promoted"));
  const a = recorded(run, "acquired", "A");
  const b = recorded(run, "acquired", "B");
  return {
    id: "failover",
    run,
    lanes: ["A", "B", "primary", "replica"],
    spans: [
      hold("A", t(a), endMs),
      hold("B", t(b), endMs),
      {
        lane: "primary",
        from: t(recorded(run, "key", "primary", "A")),
        to: killed,
        kind: "key",
        label: "A",
      },
      { lane: "primary", from: killed, to: endMs, kind: "down", label: "killed" },
      {
        lane: "replica",
        from: t(recorded(run, "event", "replica", "cut off")),
        to: promoted,
        kind: "down",
        label: "cut",
      },
      {
        lane: "replica",
        from: t(recorded(run, "key", "replica", "B")),
        to: endMs,
        kind: "key",
        label: "B",
      },
    ],
    marks: [
      { lane: "A", at: t(a), text: a.value, tone: "on" },
      { lane: "B", at: t(b), text: b.value, tone: "fail" },
      { lane: "replica", at: promoted, text: "promoted", tone: "probe" },
    ],
    endMs,
    outcome: "unsafe",
  };
}

function redlockRun(): LockRun {
  const run = RUN.redlock;
  const endMs = t(recorded(run, "final_doc", "store")) + 150;
  const marks: Mark[] = [];
  const spans: Span[] = [stopSpan(run, "A"), ...keySpans(run, "redis", "redis", endMs)];
  for (const client of ["A", "B"] as const) {
    const acquired = recorded(run, "acquired", client);
    const released = recorded(run, "release", client);
    spans.push(hold(client, t(acquired), t(released)));
    const votes = /votes (\d+\/\d+)/.exec(acquired.note)?.[1] ?? "";
    marks.push({ lane: client, at: t(acquired), text: votes, tone: "on" });
    const wrote = recorded(run, "write", client);
    marks.push({ lane: "store", at: t(wrote), text: client, tone: client === "A" ? "fail" : "on" });
  }
  return {
    id: "redlock",
    run,
    lanes: ["A", "B", "redis", "store"],
    spans,
    marks,
    endMs,
    outcome: "unsafe",
  };
}

function fencedRun(): LockRun {
  const run = RUN.fenced;
  const endMs = t(recorded(run, "final_fence", "store")) + 250;
  const spans: Span[] = [stopSpan(run, "A")];
  const marks: Mark[] = [];
  const bWrite = recorded(run, "write", "B");
  for (const client of ["A", "B"] as const) {
    const acquired = recorded(run, "acquired", client);
    const wrote = recorded(run, "write", client);
    spans.push(hold(client, t(acquired), t(wrote)));
    marks.push({ lane: client, at: t(acquired), text: acquired.value, tone: "on" });
    marks.push({
      lane: "store",
      at: t(wrote),
      text: `${client} ${acquired.value}`,
      tone: wrote.value === "1" ? "on" : "block",
    });
  }
  spans.push(
    { lane: "store", from: 0, to: t(bWrite), kind: "key", label: "fence 0" },
    {
      lane: "store",
      from: t(bWrite),
      to: endMs,
      kind: "key",
      label: `fence ${recorded(run, "final_fence").value}`,
    },
  );
  return { id: "fenced", run, lanes: ["A", "B", "store"], spans, marks, endMs, outcome: "safe" };
}

export const LOCK_RUNS: Record<SceneId, LockRun> = {
  nx: nxRun(),
  del: releaseRun("del"),
  lua: releaseRun("lua"),
  failover: failoverRun(),
  redlock: redlockRun(),
  fenced: fencedRun(),
};

/** Ranges where two or more clients believe they hold the lock at once. */
export function overlaps(scene: LockRun): readonly { from: number; to: number }[] {
  const holds = scene.spans.filter((span) => span.kind === "hold");
  const ranges: { from: number; to: number }[] = [];
  holds.forEach((one, i) =>
    holds.slice(i + 1).forEach((other) => {
      const from = Math.max(one.from, other.from);
      const to = Math.min(one.to, other.to);
      if (from < to) ranges.push({ from, to });
    }),
  );
  return ranges.sort((x, y) => x.from - y.from);
}

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 5_600, holdMs: 2_600 } as const;

/** Run time shown at `elapsed` ms into the loop. */
export function runTimeAt(
  scene: LockRun,
  elapsed: number,
  playMs: number = SCENE_TIMING.playMs,
): number {
  return Math.min(1, elapsed / playMs) * scene.endMs;
}

export const THUMBNAIL_SCENE: SceneId = "lua";
/** The thumbnail shows A, B and the key, up to B's release. */
export const THUMBNAIL_LANES: readonly LaneId[] = ["A", "B", "redis"];
export const THUMBNAIL_END_MS = t(recorded(RUN.lua, "release", "B")) + 150;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_200,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, with the overlap marked. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
