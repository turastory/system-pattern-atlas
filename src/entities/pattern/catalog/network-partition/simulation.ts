/**
 * Network partitions as recorded runs on a 3-member etcd cluster: each scene is a timeline of
 * the members (who each one calls leader, when a link was cut), the requests a client sent
 * through a member and what came back. Every time and value comes from recordedRuns.ts, which
 * copies research/verify/network-partition (quay.io/coreos/etcd:v3.6.6). Member names are the
 * containers' (np-e1 to np-e3) without the prefix.
 *
 * Thumbnail scenario (the "full" run):
 * - The leader e2 is cut off from e1 and e3; a put through e2 starts waiting.
 * - About 1.0 s after the cut e1 becomes leader on the majority side; about 0.3 s later e2 stops
 *   calling itself leader (both from status polled about every 100 ms).
 * - The put through e2 ends 7 s later with "request timed out". The viewer sees the leader band
 *   move to the other side while the cut-off side only waits.
 */
import {
  RECORDED,
  type RecordedRow,
} from "@/entities/pattern/catalog/network-partition/recordedRuns";

export type OpTone = "on" | "fail" | "block";

/** A request sent through one member, from the moment it was sent until its answer. */
export interface TimelineOp {
  readonly id: string;
  readonly lane: string;
  readonly label: string;
  readonly from: number;
  readonly to: number;
  readonly tone: OpTone;
  /** What came back, a COPY.result key, shown after the label once it answered. */
  readonly result: ResultId;
  /** The value a read returned, when `result` is "value". */
  readonly value?: string;
}

export type BandKind = "leader" | "noLeader" | "cut" | "dropIn" | "paused" | "killed";

/** A stretch of time when a member led, had no leader, was cut off, paused or killed. */
export interface Band {
  readonly lane: string;
  readonly from: number;
  readonly to: number;
  readonly kind: BandKind;
}

/** A moment worth a tick on a lane, e.g. a member raising its term in an election. */
export interface Tick {
  readonly lane: string;
  readonly at: number;
  readonly label: string;
}

/** A reading shown under the axis once the run reaches it. */
export interface Mark {
  readonly at: number;
  readonly id: MarkId;
  readonly value: string;
  readonly tone: OpTone;
}

export type ResultId = "ok" | "serverTimeout" | "clientTimeout" | "refused" | "value";
export type MarkId = "termRange" | "noLeaderFor";
export type SceneId = "full" | "clientView" | "partial" | "simplex" | "sides" | "noPreVote";

export interface TimelineScene {
  readonly id: SceneId;
  /** Lanes top to bottom: an id ("e2") and the member names shown in its chip. */
  readonly lanes: readonly { readonly id: string; readonly label: string }[];
  readonly ops: readonly TimelineOp[];
  readonly bands: readonly Band[];
  readonly ticks: readonly Tick[];
  readonly marks: readonly Mark[];
  readonly startMs: number;
  readonly endMs: number;
  /** Where the link heals, drawn as a line across the lanes; absent when it heals off screen. */
  readonly healAt?: number;
}

const short = (node: string) => node.replace("np-", "");

/** The recorded rows of run `etcd/<run>`. */
export function runRows(run: string): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === `etcd/${run}`);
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

/** A request: its "invoke" row with this label and the "respond" row for it. */
export function request(run: string, label: string, nth = 0) {
  const rows = runRows(run);
  const invoke = rows.filter((row) => row.metric === "invoke" && row.value === label)[nth];
  const respond = rows
    .filter((row) => row.metric === "respond" && row.note === label && row.node === invoke?.node)
    .filter((row) => row.tMs >= (invoke?.tMs ?? 0))
    .sort((a, b) => a.tMs - b.tMs)[0];
  if (!invoke || !respond) throw new Error(`no recorded request ${run} ${label}`);
  return { node: invoke.node, from: invoke.tMs, to: respond.tMs, answer: respond.value };
}

const resultOf = (answer: string): ResultId =>
  answer === "ok"
    ? "ok"
    : answer === "client timeout"
      ? "clientTimeout"
      : answer === "ECONNREFUSED"
        ? "refused"
        : "serverTimeout";

function op(run: string, label: string, lane: string, text: string, nth = 0): TimelineOp {
  const found = request(run, label, nth);
  const result = resultOf(found.answer);
  return {
    id: `${run}#${label}#${nth}`,
    lane,
    label: text,
    from: found.from,
    to: found.to,
    tone: result === "ok" ? "on" : "fail",
    result,
  };
}

/** Times at which `node` reported `view` ("e1@3", "none@2"), polled every ~100 ms. */
function statusAt(run: string, node: string, predicate: (view: string) => boolean): number {
  const found = runRows(run).find(
    (row) => row.metric === "status" && row.node === node && predicate(row.value),
  );
  if (!found) throw new Error(`no status ${run} ${node}`);
  return found.tMs;
}

const event = (run: string, value: string) => recorded(run, "event", { value }).tMs;

/** The leader before the cut and the two followers, as recorded. */
export function roles(run: string) {
  const leader = recorded(run, "role", { value: "leader" }).node;
  const cut = recorded(run, "event", {}).node.split(",");
  return { leader, cut };
}

function full(): TimelineScene {
  const run = "full";
  const { leader } = roles(run);
  const healed = event(run, "healed");
  const minority = op(run, "put k=v2-minority", "old", "PUT");
  const firstMajority = op(run, "put k=v2-majority", "majority", "PUT", 0);
  const secondMajority = op(run, "put k=v2-majority", "majority", "PUT", 1);
  const newLeader = runRows(run).find(
    (row) =>
      row.metric === "status" && !row.value.startsWith(leader) && !row.value.startsWith("none"),
  )!;
  const followers = ["np-e1", "np-e2", "np-e3"].filter((node) => node !== leader);
  const endMs = minority.to + 600;
  return {
    id: "full",
    lanes: [
      { id: "old", label: short(leader) },
      { id: "majority", label: followers.map(short).join(", ") },
    ],
    ops: [minority, firstMajority, secondMajority],
    bands: [
      {
        lane: "old",
        from: 0,
        to: statusAt(run, leader, (v) => v.startsWith("none")),
        kind: "leader",
      },
      { lane: "old", from: event(run, "cut off"), to: Math.min(healed, endMs), kind: "cut" },
      { lane: "majority", from: newLeader.tMs, to: endMs, kind: "leader" },
    ],
    ticks: [],
    marks: [],
    startMs: 0,
    endMs,
  };
}

function clientView(): TimelineScene {
  const run = "client-view";
  const cases = [
    ["cut", "put while cut off", "cut"],
    ["paused", "put while paused", "paused"],
    ["killed", "put while killed", "killed"],
  ] as const;
  // Each request is drawn from its own send time so the three answers line up.
  const ops = cases.map(([lane, label]) => {
    const found = op(run, label, lane, "PUT");
    return { ...found, from: 0, to: found.to - found.from };
  });
  const endMs = Math.max(...ops.map((item) => item.to)) + 300;
  return {
    id: "clientView",
    lanes: cases.map(([id]) => ({ id, label: id })),
    ops,
    bands: cases.map(([lane, , kind]) => ({ lane, from: 0, to: endMs, kind })),
    ticks: [],
    marks: [],
    startMs: 0,
    endMs,
  };
}

function oneLinkCut(run: "partial" | "simplex", endMs: number): TimelineScene {
  const { leader, cut } = roles(run);
  const follower = cut.find((node) => node !== leader)!;
  const other = ["np-e1", "np-e2", "np-e3"].find((node) => node !== leader && node !== follower)!;
  const cutAt = runRows(run).find((row) => row.metric === "event")!.tMs;
  const healed = event(run, "healed");
  const lostAt = statusAt(run, follower, (v) => v.startsWith("none"));
  const back = runRows(run).find(
    (row) => row.metric === "status" && row.node === follower && row.tMs > lostAt,
  )!.tMs;
  return {
    id: run,
    lanes: [leader, follower, other].map((node) => ({ id: short(node), label: short(node) })),
    ops: [
      op(run, `put via ${follower}`, short(follower), "PUT"),
      op(run, `put via ${other}`, short(other), "PUT"),
    ],
    bands: [
      { lane: short(leader), from: 0, to: endMs, kind: "leader" },
      {
        lane: short(leader),
        from: cutAt,
        to: Math.min(healed, endMs),
        kind: run === "simplex" ? "dropIn" : "cut",
      },
      { lane: short(follower), from: lostAt, to: Math.min(back, endMs), kind: "noLeader" },
    ],
    ticks: [],
    marks: [],
    startMs: 0,
    endMs,
    healAt: healed,
  };
}

function sides(): TimelineScene {
  const run = "full";
  const { leader } = roles(run);
  const followers = ["np-e1", "np-e2", "np-e3"].filter((node) => node !== leader);
  const stale = op(run, "get k serializable", "old", "GET serializable");
  const fresh = op(run, "get k linearizable", "majority", "GET", 0);
  const refused = op(run, "get k linearizable", "old", "GET linearizable", 1);
  const value = (node: string) =>
    runRows(run).find((row) => row.metric === "value" && row.node === node)!.value;
  const majorityNode = request(run, "get k linearizable", 0).node;
  return {
    id: "sides",
    lanes: [
      { id: "old", label: short(leader) },
      { id: "majority", label: followers.map(short).join(", ") },
    ],
    ops: [
      { ...stale, result: "value", tone: "block", value: value(leader) },
      { ...fresh, result: "value", value: value(majorityNode) },
      refused,
    ],
    bands: [
      { lane: "old", from: stale.from - 200, to: refused.to + 300, kind: "cut" },
      { lane: "majority", from: stale.from - 200, to: refused.to + 300, kind: "leader" },
    ],
    ticks: [],
    marks: [],
    startMs: stale.from - 200,
    endMs: refused.to + 300,
  };
}

/** Terms the cut-off member raised to, from "became candidate at term N" lines in its log. */
export function candidateTerms(run: string): { at: number; term: number }[] {
  return runRows(run)
    .filter((row) => row.metric === "raft" && row.value.startsWith("became candidate"))
    .map((row) => ({ at: row.tMs, term: Number(row.value.split(" ").at(-1)) }));
}

function noPreVote(): TimelineScene {
  const run = "partial-noprevote";
  const { leader, cut } = roles(run);
  const follower = cut.find((node) => node !== leader)!;
  const other = ["np-e1", "np-e2", "np-e3"].find((node) => node !== leader && node !== follower)!;
  const healed = event(run, "healed");
  const lost = statusAt(run, leader, (v) => v.startsWith("none"));
  const lostOther = statusAt(run, other, (v) => v.startsWith("none"));
  const elected = runRows(run).find(
    (row) => row.metric === "status" && row.tMs > lost && !row.value.startsWith("none"),
  )!;
  const endMs = elected.tMs + 900;
  const terms = candidateTerms(run).filter(({ at, term }) => at <= endMs && term > 2);
  const finalTerm = elected.value.split("@")[1]!;
  return {
    id: "noPreVote",
    lanes: [follower, leader, other].map((node) => ({ id: short(node), label: short(node) })),
    ops: [],
    bands: [
      { lane: short(leader), from: 0, to: lost, kind: "leader" },
      {
        lane: short(follower),
        from: runRows(run).find((row) => row.metric === "event")!.tMs,
        to: healed,
        kind: "cut",
      },
      {
        lane: short(follower),
        from: statusAt(run, follower, (v) => v.startsWith("none")),
        to: elected.tMs,
        kind: "noLeader",
      },
      { lane: short(leader), from: lost, to: elected.tMs, kind: "noLeader" },
      { lane: short(other), from: lostOther, to: elected.tMs, kind: "noLeader" },
      { lane: short(elected.value.split("@")[0]!), from: elected.tMs, to: endMs, kind: "leader" },
    ],
    ticks: terms.map(({ at, term }) => ({ lane: short(follower), at, label: String(term) })),
    marks: [
      { at: elected.tMs, id: "termRange", value: finalTerm, tone: "fail" },
      {
        at: elected.tMs,
        id: "noLeaderFor",
        value: ((elected.tMs - lost) / 1000).toFixed(1),
        tone: "fail",
      },
    ],
    startMs: 0,
    endMs,
    healAt: healed,
  };
}

export const SCENES: Record<SceneId, TimelineScene> = {
  full: full(),
  clientView: clientView(),
  partial: oneLinkCut("partial", recorded("partial", "event", { value: "healed" }).tMs + 900),
  simplex: oneLinkCut("simplex", 14_000),
  sides: sides(),
  noPreVote: noPreVote(),
};

/** How a bar looks at run time `at`. */
export type OpPhase = "pending" | "running" | "done";

export function phaseAt(item: TimelineOp, at: number): OpPhase {
  if (at < item.from) return "pending";
  return at < item.to ? "running" : "done";
}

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

export const THUMBNAIL_SCENE: SceneId = "full";

export const THUMBNAIL_SCENARIO = {
  playMs: 4_200,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, with the new leader and the timed-out put. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
