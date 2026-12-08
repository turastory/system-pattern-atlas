/**
 * Leader election as recorded runs: three candidates (c1, c2, c3) on one etcd 3.6.6 member, and
 * three client-go electors on k3s v1.34.2 with a Lease lock, each in its own container. Every time
 * and value comes from recordedRuns.ts, which copies research/verify/leader-election. t = 0 is when
 * the docker command that killed, paused or signalled the first leader returned on the host.
 * Candidates stamp their events with the container VM clock, so gaps under about 20 ms between
 * t = 0 (or "resumed") and their events are below what the runs resolve.
 *
 * Thumbnail scenario (the "lease" scene, etcd election with a 5 s lease):
 * - c1 leads and does its work every 250 ms.
 * - c1's container is killed with docker kill; nobody leads while its lease runs out.
 * - About 3.8 s later c2 is elected and the work goes on there.
 */
import {
  RECORDED,
  type RecordedRow,
} from "@/entities/pattern/catalog/leader-election/recordedRuns";

export type BandKind = "leader" | "stopped" | "killed" | "stale" | "noLeader";

export interface Band {
  readonly lane: string;
  readonly from: number;
  readonly to: number;
  readonly kind: BandKind;
}

/** One unit of the leader's work (an etcd put or txn), a tick on its lane. */
export interface Tick {
  readonly lane: string;
  readonly at: number;
}

export type FlagId =
  | "killed"
  | "stopped"
  | "resumed"
  | "terminated"
  | "resigned"
  | "elected"
  | "stepDown"
  | "notLeader"
  | "stoppedLeading"
  | "handover";

/** A labelled moment on a lane; `value` is filled into the label (seconds, a reason). */
export interface Flag {
  readonly lane: string;
  readonly at: number;
  readonly id: FlagId;
  readonly value?: string;
}

export type MarkId = "noLeaderFor" | "keyHeldBy" | "handover" | "handoverMs";

export interface Mark {
  readonly at: number;
  readonly id: MarkId;
  readonly values: readonly string[];
}

export type SceneId = "plain" | "lease" | "ttl" | "resign" | "pause" | "kube";

export interface TimelineScene {
  readonly id: SceneId;
  readonly lanes: readonly { readonly id: string; readonly label: string }[];
  readonly bands: readonly Band[];
  readonly ticks: readonly Tick[];
  readonly flags: readonly Flag[];
  /** Nobody leads in this window: drawn as a bracket under the lanes. */
  readonly gap?: { readonly from: number; readonly to: number };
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

const CANDIDATES = ["c1", "c2", "c3"] as const;
const lanes = () => CANDIDATES.map((id) => ({ id, label: id }));

/** The leader killed, stopped or told to leave at t = 0. */
export function firstLeader(run: string): RecordedRow {
  const row = runRows(run).find(
    (item) => item.metric === "elected" && item.note === "first leader",
  );
  if (!row) throw new Error(`no first leader in ${run}`);
  return row;
}

/**
 * The candidate elected after the first leader, if any. After a resign it can carry a t below 0:
 * the handover finished before the docker command returned on the host.
 */
export function nextLeader(run: string): RecordedRow | undefined {
  const first = firstLeader(run);
  return runRows(run).find(
    (row) => row.metric === "elected" && row.node !== first.node && row.tMs > first.tMs,
  );
}

/** ms between the resigning leader's "resigned" row and the next leader's election, both from the VM clock. */
export function resignHandoverMs(): number {
  return Math.abs(nextLeader("resign")!.tMs - recorded("resign", "resigned").tMs);
}

/** Recorded time from t = 0 to the next leader, in ms. */
export function handoverMs(run: string): number {
  return Number(recorded(run, "handover_ms", { node: "summary" }).value);
}

const work = (run: string, endMs: number): Tick[] =>
  runRows(run)
    .filter((row) => row.metric === "work" && row.value.startsWith("ok") && row.tMs <= endMs)
    .map((row) => ({ lane: row.node, at: row.tMs }));

const seconds = (ms: number) => (ms / 1000).toFixed(1);

function plain(): TimelineScene {
  const run = "plain";
  const first = firstLeader(run);
  const killed = recorded(run, "event", { value: "killed" }).tMs;
  const endMs = recorded(run, "handover_ms", { node: "summary" }).tMs;
  return {
    id: "plain",
    lanes: lanes(),
    bands: [
      { lane: first.node, from: first.tMs, to: killed, kind: "leader" },
      { lane: first.node, from: killed, to: endMs, kind: "killed" },
    ],
    ticks: work(run, endMs),
    flags: [{ lane: first.node, at: killed, id: "killed" }],
    gap: { from: killed, to: endMs },
    marks: [
      { at: endMs, id: "noLeaderFor", values: [seconds(endMs - killed)] },
      { at: endMs, id: "keyHeldBy", values: [recorded(run, "key_le-plain").value] },
    ],
    startMs: first.tMs - 300,
    endMs,
  };
}

function killScene(run: string): TimelineScene {
  const first = firstLeader(run);
  const next = nextLeader(run)!;
  const killed = recorded(run, "event", { value: "killed" }).tMs;
  const endMs = next.tMs + 650;
  return {
    id: "lease",
    lanes: lanes(),
    bands: [
      { lane: first.node, from: first.tMs, to: killed, kind: "leader" },
      { lane: first.node, from: killed, to: endMs, kind: "killed" },
      { lane: next.node, from: next.tMs, to: endMs, kind: "leader" },
    ],
    ticks: work(run, endMs),
    flags: [
      { lane: first.node, at: killed, id: "killed" },
      { lane: next.node, at: next.tMs, id: "elected" },
    ],
    gap: { from: killed, to: next.tMs },
    marks: [
      {
        at: next.tMs,
        id: "handover",
        values: [seconds(handoverMs(run)), recorded(run, "lease_ttl").value],
      },
    ],
    startMs: first.tMs - 300,
    endMs,
  };
}

/** The first kill run of each lease length, one lane each. */
export const TTL_RUNS = ["kill/ttl2/1", "kill/ttl5/1", "kill/ttl10/1"] as const;

function ttl(): TimelineScene {
  const endMs = Math.max(...TTL_RUNS.map(handoverMs)) + 900;
  return {
    id: "ttl",
    lanes: TTL_RUNS.map((run) => ({ id: run, label: `${recorded(run, "lease_ttl").value}s` })),
    bands: TTL_RUNS.flatMap((run): Band[] => [
      { lane: run, from: -1200, to: 0, kind: "leader" },
      { lane: run, from: 0, to: handoverMs(run), kind: "noLeader" },
      { lane: run, from: handoverMs(run), to: endMs, kind: "leader" },
    ]),
    ticks: [],
    flags: TTL_RUNS.flatMap((run): Flag[] => [
      { lane: run, at: 0, id: "killed" },
      { lane: run, at: handoverMs(run), id: "handover", value: seconds(handoverMs(run)) },
    ]),
    marks: [],
    startMs: -1200,
    endMs,
  };
}

function resign(): TimelineScene {
  const run = "resign";
  const first = firstLeader(run);
  const next = nextLeader(run)!;
  const resigned = recorded(run, "resigned").tMs;
  const endMs = 900;
  return {
    id: "resign",
    lanes: lanes(),
    bands: [
      { lane: first.node, from: first.tMs, to: resigned, kind: "leader" },
      { lane: next.node, from: next.tMs, to: endMs, kind: "leader" },
    ],
    ticks: work(run, endMs),
    flags: [
      { lane: first.node, at: resigned, id: "resigned" },
      { lane: next.node, at: next.tMs, id: "elected" },
    ],
    gap: { from: 0, to: Math.max(0, next.tMs) },
    marks: [{ at: next.tMs, id: "handoverMs", values: [String(resignHandoverMs())] }],
    startMs: first.tMs - 300,
    endMs,
  };
}

function pause(): TimelineScene {
  const run = "pause";
  const first = firstLeader(run);
  const next = nextLeader(run)!;
  const stopped = recorded(run, "event", { value: "stopped" }).tMs;
  const resumed = recorded(run, "event", { value: "resumed" }).tMs;
  const stepDown = recorded(run, "step_down");
  const endMs = stepDown.tMs + 900;
  return {
    id: "pause",
    lanes: lanes(),
    bands: [
      { lane: first.node, from: first.tMs, to: stopped, kind: "leader" },
      { lane: first.node, from: stopped, to: resumed, kind: "stopped" },
      { lane: first.node, from: stopped, to: stepDown.tMs, kind: "stale" },
      { lane: next.node, from: next.tMs, to: endMs, kind: "leader" },
    ],
    ticks: work(run, endMs),
    flags: [
      { lane: first.node, at: stopped, id: "stopped" },
      { lane: next.node, at: next.tMs, id: "elected" },
      { lane: first.node, at: stepDown.tMs, id: "stepDown", value: stepDown.value },
    ],
    gap: { from: stopped, to: next.tMs },
    marks: [],
    startMs: first.tMs - 300,
    endMs,
  };
}

/** client-go elector whose container was frozen with docker pause for 20 s on k3s. */
function kube(): TimelineScene {
  const run = "k8s-pause";
  const stopped = recorded(run, "event", { value: "stopped" });
  const resumed = recorded(run, "event", { value: "resumed" }).tMs;
  const next = recorded(run, "started_leading");
  const notLeader = recorded(run, "is_leader", { node: stopped.node, value: "false" }).tMs;
  const stoppedLeading = recorded(run, "stopped_leading", { node: stopped.node }).tMs;
  const firstRenew = recorded(run, "holder", { value: stopped.node }).tMs;
  const endMs = stoppedLeading + 1200;
  return {
    id: "kube",
    // c1 sits in the middle lane so its stacked flags stay clear of the header.
    lanes: ["c2", "c1", "c3"].map((id) => ({ id, label: id })),
    bands: [
      { lane: stopped.node, from: firstRenew - 300, to: stopped.tMs, kind: "leader" },
      { lane: stopped.node, from: stopped.tMs, to: resumed, kind: "stopped" },
      { lane: stopped.node, from: stopped.tMs, to: stoppedLeading, kind: "stale" },
      { lane: next.node, from: next.tMs, to: endMs, kind: "leader" },
    ],
    ticks: [],
    flags: [
      { lane: stopped.node, at: stopped.tMs, id: "stopped" },
      { lane: next.node, at: next.tMs, id: "elected" },
      { lane: stopped.node, at: notLeader, id: "notLeader" },
      { lane: stopped.node, at: stoppedLeading, id: "stoppedLeading" },
    ],
    gap: { from: stopped.tMs, to: next.tMs },
    marks: [],
    startMs: firstRenew - 1200,
    endMs,
  };
}

export const SCENES: Record<SceneId, TimelineScene> = {
  plain: plain(),
  lease: killScene("kill/ttl5/1"),
  ttl: ttl(),
  resign: resign(),
  pause: pause(),
  kube: kube(),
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

export const THUMBNAIL_SCENE: SceneId = "lease";

export const THUMBNAIL_SCENARIO = {
  playMs: 4_200,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, the new leader working after the gap. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
