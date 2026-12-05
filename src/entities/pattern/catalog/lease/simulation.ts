/**
 * Leases as recorded runs: etcd 3.6.6 leases granted, renewed and left to expire, renewals held
 * up by a network stall, a holder whose renewals stop getting through deciding on its own when
 * to stop, and the kubelet's node Lease on k3s v1.34.2. Every time and value comes from
 * recordedRuns.ts, which copies research/verify/lease.
 *
 * Thumbnail scenario (the "send" scene):
 * - Holder A renews its 3 s lease every second; at t = 0 its renewals stop getting through.
 * - A counts the TTL from when it sent its last renewal, minus a 500 ms margin, and stops.
 * - The lease expires a moment later and B takes the lock; the two never overlap.
 */
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/lease/recordedRuns";

export type BandKind = "lease" | "key" | "stale" | "stall" | "dropped";

export interface Band {
  readonly lane: string;
  readonly from: number;
  readonly to: number;
  readonly kind: BandKind;
}

/** A request with a visible duration: sent at `from`, answered at `to`. */
export interface Op {
  readonly lane: string;
  readonly from: number;
  readonly to: number;
  readonly ok: boolean;
}

export type FlagId =
  | "granted"
  | "lastSent"
  | "lastReply"
  | "dropped"
  | "stopped"
  | "deleted"
  | "acquired"
  | "gone"
  | "renew";

export interface Flag {
  readonly lane: string;
  readonly at: number;
  readonly id: FlagId;
  readonly value?: string;
}

export type MarkId = "expiredAfter" | "kept" | "lost" | "overlap" | "ahead" | "interval";

export interface Mark {
  readonly at: number;
  readonly id: MarkId;
  readonly values: readonly string[];
  readonly tone: "on" | "fail" | "probe";
}

export type SceneId = "expiry" | "interval" | "recv" | "send" | "node";

export interface TimelineScene {
  readonly id: SceneId;
  readonly lanes: readonly { readonly id: string; readonly label: string }[];
  readonly bands: readonly Band[];
  readonly ops: readonly Op[];
  readonly flags: readonly Flag[];
  readonly marks: readonly Mark[];
  readonly startMs: number;
  readonly endMs: number;
}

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

const seconds = (ms: number) => (ms / 1000).toFixed(1);

/** Keepalive rows of a run: sent time (from the note when recorded), reply time, outcome. */
export function keepalives(run: string): Op[] {
  return runRows(run)
    .filter((row) => row.metric === "keepalive")
    .map((row) => {
      const sent = /sent at ([\d.]+)/.exec(row.note);
      return {
        lane: run,
        from: sent ? Number(sent[1]) : row.tMs,
        to: row.tMs,
        ok: row.value !== "lease gone",
      };
    });
}

export const EXPIRY_RUN = "expiry/ttl5/1";

function expiry(): TimelineScene {
  const run = EXPIRY_RUN;
  const renewals = keepalives(run).map((op) => ({ ...op, lane: "holder" }));
  const last = renewals.at(-1)!.to;
  const deleted = recorded(run, "key_deleted").tMs;
  const endMs = deleted + 900;
  return {
    id: "expiry",
    lanes: [
      { id: "holder", label: "A" },
      { id: "etcd", label: "etcd" },
    ],
    bands: [
      { lane: "holder", from: 0, to: deleted, kind: "lease" },
      { lane: "etcd", from: 0, to: deleted, kind: "key" },
    ],
    ops: renewals,
    flags: [
      { lane: "holder", at: last, id: "lastSent" },
      { lane: "etcd", at: deleted, id: "deleted" },
    ],
    marks: [
      {
        at: deleted,
        id: "expiredAfter",
        values: [
          seconds(Number(recorded(run, "expired_after_ms").value)),
          recorded(run, "granted").value.replace("TTL ", ""),
        ],
        tone: "on",
      },
    ],
    startMs: -400,
    endMs,
  };
}

export const INTERVAL_RUNS = ["interval/1000", "interval/2500"] as const;

function interval(): TimelineScene {
  const stall = recorded(INTERVAL_RUNS[0], "event", { value: "stall" }).tMs;
  const resume = recorded(INTERVAL_RUNS[0], "event", { value: "resume" }).tMs;
  const endMs = 9_400;
  const ops = INTERVAL_RUNS.flatMap(keepalives);
  const lost = ops.find((op) => !op.ok)!;
  return {
    id: "interval",
    lanes: INTERVAL_RUNS.map((run) => ({ id: run, label: `${Number(run.split("/")[1]) / 1000}s` })),
    bands: [
      ...INTERVAL_RUNS.map((run) => ({
        lane: run,
        from: stall,
        to: resume,
        kind: "stall" as const,
      })),
      { lane: INTERVAL_RUNS[0], from: 0, to: endMs, kind: "lease" },
      { lane: INTERVAL_RUNS[1], from: 0, to: lost.to, kind: "lease" },
    ],
    ops,
    flags: [{ lane: lost.lane, at: lost.to, id: "gone" }],
    marks: [
      { at: endMs, id: "kept", values: ["1"], tone: "probe" },
      { at: lost.to, id: "lost", values: ["2.5"], tone: "fail" },
    ],
    startMs: -300,
    endMs,
  };
}

function stepdown(base: "recv" | "send"): TimelineScene {
  const run = `stepdown/${base}`;
  const lastSent = recorded(run, "last_renewal_sent").tMs;
  const lastReply = recorded(run, "last_reply").tMs;
  const stopped = recorded(run, "stopped", { node: "A" }).tMs;
  const deleted = recorded(run, "key_deleted").tMs;
  const acquired = recorded(run, "acquired", { node: "B" }).tMs;
  const endMs = Math.max(stopped, acquired) + 900;
  const overlap = Number(recorded(run, "overlap_ms").value);
  return {
    id: base,
    // A sits in the middle lane so its stacked flags stay clear of the header.
    lanes: [
      { id: "etcd", label: "etcd" },
      { id: "A", label: "A" },
      { id: "B", label: "B" },
    ],
    bands: [
      { lane: "A", from: -1600, to: Math.min(stopped, deleted), kind: "lease" },
      ...(stopped > deleted
        ? [{ lane: "A", from: deleted, to: stopped, kind: "stale" as const }]
        : []),
      { lane: "A", from: 0, to: endMs, kind: "dropped" },
      { lane: "etcd", from: -1600, to: deleted, kind: "key" },
      { lane: "B", from: acquired, to: endMs, kind: "lease" },
    ],
    ops: [{ lane: "A", from: lastSent, to: lastReply, ok: true }],
    flags: [
      { lane: "A", at: lastSent, id: "lastSent" },
      { lane: "A", at: lastReply, id: "lastReply" },
      { lane: "A", at: stopped, id: "stopped" },
      { lane: "etcd", at: deleted, id: "deleted" },
      { lane: "B", at: acquired, id: "acquired" },
    ],
    marks:
      overlap > 0
        ? [{ at: stopped, id: "overlap", values: [seconds(overlap)], tone: "fail" }]
        : [
            {
              at: acquired,
              id: "ahead",
              values: [seconds(Number(recorded(run, "a_stop_before_expiry_ms").value))],
              tone: "probe",
            },
          ],
    startMs: -1600,
    endMs,
  };
}

/** kubelet renewals of its node Lease, read every 500 ms. */
export function nodeRenewals(): readonly { readonly at: number; readonly renewTime: number }[] {
  return runRows("k8s-node-lease")
    .filter((row) => row.metric === "renewTime")
    .map((row) => ({ at: row.tMs, renewTime: Date.parse(row.value) }));
}

export function nodeLeaseSeconds(): number {
  return Number(/leaseDurationSeconds (\d+)/.exec(runRows("k8s-node-lease")[0]!.note)![1]);
}

function node(): TimelineScene {
  const renewals = nodeRenewals();
  const endMs = renewals.at(-1)!.at + 2500;
  return {
    id: "node",
    lanes: [{ id: "node", label: "node" }],
    bands: [{ lane: "node", from: renewals[0]!.at, to: endMs, kind: "lease" }],
    ops: [],
    flags: renewals.map((renewal, index) => ({
      lane: "node",
      at: renewal.at,
      id: "renew",
      value: index === 0 ? undefined : seconds(renewal.renewTime - renewals[index - 1]!.renewTime),
    })),
    marks: [
      { at: renewals[1]!.at, id: "interval", values: [String(nodeLeaseSeconds())], tone: "on" },
    ],
    startMs: -1500,
    endMs,
  };
}

export const SCENES: Record<SceneId, TimelineScene> = {
  expiry: expiry(),
  interval: interval(),
  recv: stepdown("recv"),
  send: stepdown("send"),
  node: node(),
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

export const THUMBNAIL_SCENE: SceneId = "send";

export const THUMBNAIL_SCENARIO = {
  playMs: 4_200,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, A stopped before B took the lock. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
