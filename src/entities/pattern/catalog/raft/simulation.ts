/**
 * Raft as recorded runs on etcd v3.6 (research/verify/raft, copied to recordedRuns.ts): a
 * 3-member cluster where a leader is killed, a member is cut off with iptables, a put goes to a
 * cut-off leader, and a fourth member joins as a learner. Each scene is a few frames: each
 * member's role, raft term and commit index, and one request or event with its recorded result.
 * Terms, indexes and results come from recorded rows; the log cells in the conflict scene follow
 * from the recorded indexes and the "found conflict" line in the old leader's log.
 *
 * Thumbnail scenario (the "election" scene):
 * - Three members at term 2; e2 leads.
 * - e2 is killed; e1 and e3 hear no heartbeat until their election timeout runs out.
 * - e3 becomes leader at term 3, 1,009 ms after the kill (heartbeat 100 ms, election 1,000 ms).
 */
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/raft/recordedRuns";

export type SceneId =
  "replicate" | "election" | "timeouts" | "commit" | "conflict" | "restriction" | "learner";

export function runRows(run: string): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === `etcd/${run}`);
}

/** The first row of `run` with this metric whose note (or value) matches. */
export function recorded(run: string, metric: string, match: RegExp = /.*/): RecordedRow {
  const found = runRows(run).find(
    (row) => row.metric === metric && (match.test(row.note) || match.test(row.value)),
  );
  if (!found) throw new Error(`no recorded row ${run} ${metric} ${match}`);
  return found;
}

export interface Status {
  readonly leader: string;
  readonly term: number;
  readonly index: number;
  readonly applied: number;
}

/** "rf-e2@2 index=8 applied=8" as the member reported it. */
export function parseStatus(value: string): Status {
  const match = /^(\S+)@(\d+) index=(\d+) applied=(\d+)$/.exec(value);
  if (!match) throw new Error(`not a status: ${value}`);
  return {
    leader: match[1]!.replace("rf-", ""),
    term: Number(match[2]),
    index: Number(match[3]),
    applied: Number(match[4]),
  };
}

/** The status `node` reported in `run` with a note matching `note`. */
export function statusOf(run: string, node: string, note: RegExp): Status {
  const row = runRows(run).find(
    (item) => item.metric === "status" && item.node === `rf-${node}` && note.test(item.note),
  );
  if (!row) throw new Error(`no status ${run} ${node} ${note}`);
  return parseStatus(row.value);
}

/** Milliseconds in a note such as "trial 1: 1009.1 ms after docker kill of rf-e2". */
export function msIn(note: string): number {
  const match = /([\d.]+) ms after/.exec(note);
  if (!match) throw new Error(`no ms in ${note}`);
  return Number(match[1]);
}

export type MemberState = "up" | "down" | "cut" | "paused" | "absent";
export type Role = "leader" | "follower" | "candidate" | "learner" | "none";

/** One entry of a member's log: its index, the term it was created in, whether committed. */
export interface LogCell {
  readonly index: number;
  readonly term: number;
  readonly committed: boolean;
}

export interface MemberView {
  readonly id: string;
  readonly state: MemberState;
  readonly role: Role;
  readonly term?: number;
  readonly index?: number;
  /** The tail of the member's log, in the conflict scene. */
  readonly log?: readonly LogCell[];
}

export type Tone = "on" | "fail" | "block" | "probe";

/** The step in progress, as a caption id the copy turns into words, and its numbers. */
export interface Caption {
  readonly id: string;
  readonly args?: Readonly<Record<string, string | number>>;
  readonly tone?: Tone;
}

export interface Frame {
  readonly members: readonly MemberView[];
  readonly caption: Caption;
  /** A message drawn from one member to others. */
  readonly message?: { readonly from: string; readonly to: readonly string[]; readonly tone: Tone };
}

export interface NodeScene {
  readonly id: SceneId;
  readonly kind: "nodes";
  readonly frames: readonly Frame[];
}

/** Elections after a killed leader, per election-timeout setting. */
export interface TimingScene {
  readonly id: SceneId;
  readonly kind: "timing";
  readonly rows: readonly {
    readonly heartbeat: number;
    readonly election: number;
    readonly ms: readonly number[];
  }[];
}

export type Scene = NodeScene | TimingScene;

const member = (
  id: string,
  role: Role,
  status?: { readonly term?: number; readonly index?: number },
  state: MemberState = "up",
  log?: readonly LogCell[],
): MemberView => ({ id, state, role, term: status?.term, index: status?.index, log });

function replicateScene(): NodeScene {
  const run = "steady";
  const leader = recorded(run, "role").node.replace("rf-", "");
  const ids = ["e1", "e2", "e3"];
  const before = (id: string) => statusOf(run, id, /before/);
  const after = (id: string) => statusOf(run, id, /after/);
  const role = (id: string): Role => (id === leader ? "leader" : "follower");
  const put = recorded(run, "respond");
  const tookMs = (put.tMs - recorded(run, "invoke").tMs).toFixed(1);
  return {
    id: "replicate",
    kind: "nodes",
    frames: [
      {
        members: ids.map((id) => member(id, role(id), before(id))),
        caption: { id: "putTo", args: { node: leader, put: "put x=1" } },
      },
      {
        members: ids.map((id) =>
          member(
            id,
            role(id),
            id === leader ? { ...before(id), index: after(id).index } : before(id),
          ),
        ),
        caption: { id: "append", args: { node: leader, index: after(leader).index } },
        message: { from: leader, to: ids.filter((id) => id !== leader), tone: "on" },
      },
      {
        members: ids.map((id) => member(id, role(id), after(id))),
        caption: { id: "putOk", args: { ms: tookMs, index: after(leader).index }, tone: "probe" },
      },
    ],
  };
}

/** The timing trial the election scene and the thumbnail replay. */
export const ELECTION_TRIAL = { run: "timing-1000", trial: 1 } as const;

function electionScene(): NodeScene {
  const { run, trial } = ELECTION_TRIAL;
  const start = runRows(run).find((row) => row.metric === "trial" && row.value === String(trial))!;
  const killed = start.node.replace("rf-", "");
  const before = parseStatus(/leader (\S+@\d+ index=\d+ applied=\d+)/.exec(start.note)![1]!);
  const won = runRows(run).find(
    (row) => row.metric === "new leader" && row.note.startsWith(`trial ${trial}:`),
  )!;
  const winner = won.node.replace("rf-", "");
  const term = Number(won.value.split("@")[1]);
  const ids = ["e1", "e2", "e3"];
  const others = ids.filter((id) => id !== killed);
  const at = (id: string, role: Role, t: number, state: MemberState = "up") =>
    member(id, role, { term: t, index: before.index }, state);
  return {
    id: "election",
    kind: "nodes",
    frames: [
      {
        members: ids.map((id) => at(id, id === killed ? "leader" : "follower", before.term)),
        caption: { id: "heartbeat", args: { node: killed } },
        message: { from: killed, to: others, tone: "on" },
      },
      {
        members: ids.map((id) =>
          id === killed ? at(id, "none", before.term, "down") : at(id, "follower", before.term),
        ),
        caption: { id: "killed", args: { node: killed } },
      },
      {
        members: ids.map((id) =>
          id === killed
            ? at(id, "none", before.term, "down")
            : id === winner
              ? at(id, "candidate", term)
              : at(id, "follower", before.term),
        ),
        caption: { id: "candidate", args: { node: winner, term } },
        message: { from: winner, to: others.filter((id) => id !== winner), tone: "block" },
      },
      {
        members: ids.map((id) =>
          id === killed
            ? at(id, "none", before.term, "down")
            : at(id, id === winner ? "leader" : "follower", term),
        ),
        caption: { id: "elected", args: { node: winner, term, ms: Math.round(msIn(won.note)) } },
        message: { from: winner, to: others.filter((id) => id !== winner), tone: "probe" },
      },
    ],
  };
}

export const TIMINGS = [
  { heartbeat: 50, election: 500 },
  { heartbeat: 100, election: 1000 },
  { heartbeat: 300, election: 3000 },
] as const;

/** Milliseconds from docker kill to a new leader, per trial, for one election-timeout. */
export function electionTimes(election: number): number[] {
  return runRows(`timing-${election}`)
    .filter((row) => row.metric === "new leader")
    .map((row) => msIn(row.note));
}

function timeoutsScene(): TimingScene {
  return {
    id: "timeouts",
    kind: "timing",
    rows: TIMINGS.map((timing) => ({ ...timing, ms: electionTimes(timing.election) })),
  };
}

function commitScene(): NodeScene {
  const run = "commit";
  const leader = recorded(run, "role").node.replace("rf-", "");
  const cut = recorded(run, "event", /cut off/).node.replace("rf-", "");
  const ids = ["e1", "e2", "e3"];
  const role = (id: string): Role => (id === leader ? "leader" : "follower");
  const before = (id: string) => statusOf(run, id, /before/);
  const during = (id: string) => statusOf(run, id, /cut off/);
  const after = (id: string) => statusOf(run, id, /after the heal/);
  const put = recorded(run, "respond");
  const caught = recorded(run, "caught up");
  const healed = recorded(run, "event", /healed/);
  return {
    id: "commit",
    kind: "nodes",
    frames: [
      {
        members: ids.map((id) => member(id, role(id), before(id))),
        caption: { id: "cut", args: { node: cut } },
      },
      {
        members: ids.map((id) => member(id, role(id), before(id), id === cut ? "cut" : "up")),
        caption: { id: "putTo", args: { node: leader, put: "put x=2" } },
        message: { from: leader, to: ids.filter((id) => id !== leader), tone: "on" },
      },
      {
        members: ids.map((id) => member(id, role(id), during(id), id === cut ? "cut" : "up")),
        caption: {
          id: "committed",
          args: { index: during(leader).index, result: put.value },
          tone: "probe",
        },
      },
      {
        members: ids.map((id) => member(id, role(id), after(id))),
        caption: {
          id: "caughtUp",
          args: { node: cut, index: after(cut).index, ms: (caught.tMs - healed.tMs).toFixed(0) },
          tone: "probe",
        },
        message: { from: leader, to: [cut], tone: "probe" },
      },
    ],
  };
}

/** The old leader's conflicting entry, from the "found conflict" line in its log. */
export function conflictLine() {
  const row = runRows("conflict").find((item) => /found conflict/.test(item.value))!;
  const match =
    /found conflict at index (\d+) \[existing term: (\d+), conflicting term: (\d+)\]/.exec(
      row.value,
    )!;
  return {
    node: row.node.replace("rf-", ""),
    index: Number(match[1]),
    existing: Number(match[2]),
    conflicting: Number(match[3]),
  };
}

function conflictScene(): NodeScene {
  const run = "conflict";
  const old = recorded(run, "role").node.replace("rf-", "");
  const ids = ["e1", "e2", "e3"];
  const others = ids.filter((id) => id !== old);
  const before = statusOf(run, old, /before/);
  const during = (id: string) => statusOf(run, id, /during/);
  const healed = (id: string) => statusOf(run, id, /after the heal/);
  const newLeader = during(others[0]!).leader;
  const conflict = conflictLine();
  const majorityIndex = during(newLeader).index;
  const base: LogCell = { index: before.index, term: before.term, committed: true };
  const oldTail: LogCell = { index: conflict.index, term: conflict.existing, committed: false };
  const newTail: LogCell[] = [
    { index: conflict.index, term: conflict.conflicting, committed: true },
    { index: majorityIndex, term: conflict.conflicting, committed: true },
  ];
  const minority = recorded(run, "respond", /minority/);
  const read = recorded(run, "value");
  const roleOf = (id: string, leader: string): Role => (id === leader ? "leader" : "follower");
  return {
    id: "conflict",
    kind: "nodes",
    frames: [
      {
        members: ids.map((id) =>
          member(id, roleOf(id, old), before, id === old ? "cut" : "up", [base]),
        ),
        caption: { id: "cut", args: { node: old } },
      },
      {
        members: ids.map((id) =>
          member(
            id,
            roleOf(id, old),
            before,
            id === old ? "cut" : "up",
            id === old ? [base, oldTail] : [base],
          ),
        ),
        caption: { id: "minorityPut", args: { node: old, result: minority.value }, tone: "fail" },
      },
      {
        members: ids.map((id) =>
          id === old
            ? member(id, "follower", before, "cut", [base, oldTail])
            : member(id, roleOf(id, newLeader), during(id), "up", [base, ...newTail]),
        ),
        caption: {
          id: "newTerm",
          args: { node: newLeader, term: conflict.conflicting, index: majorityIndex },
          tone: "probe",
        },
      },
      {
        members: ids.map((id) =>
          id === old
            ? member(id, "follower", { term: conflict.conflicting, index: before.index }, "up", [
                base,
                oldTail,
              ])
            : member(id, roleOf(id, newLeader), during(id), "up", [base, ...newTail]),
        ),
        caption: {
          id: "found",
          args: {
            node: old,
            index: conflict.index,
            existing: conflict.existing,
            conflicting: conflict.conflicting,
          },
          tone: "block",
        },
        message: { from: newLeader, to: [old], tone: "block" },
      },
      {
        // After the heal every member reports one more entry; only a term-3 leader appends now.
        members: ids.map((id) =>
          member(id, roleOf(id, newLeader), healed(id), "up", [
            base,
            ...newTail,
            ...(healed(id).index > majorityIndex
              ? [{ index: healed(id).index, term: conflict.conflicting, committed: true }]
              : []),
          ]),
        ),
        caption: { id: "readOld", args: { node: old, value: read.value }, tone: "probe" },
      },
    ],
  };
}

/** The restriction trial whose log shows the rejected vote. */
export function rejectedVote() {
  const row = runRows("restriction").find((item) =>
    /rejected MsgPreVote from rf-e3/.test(item.value),
  )!;
  const match =
    /\[logterm: (\d+), index: (\d+), vote: \S+\] rejected MsgPreVote from rf-(\w+) \[logterm: (\d+), index: (\d+)\] at term (\d+)/.exec(
      row.value,
    )!;
  return {
    voter: row.node.replace("rf-", ""),
    voterTerm: Number(match[1]),
    voterIndex: Number(match[2]),
    candidate: match[3]!,
    candidateTerm: Number(match[4]),
    candidateIndex: Number(match[5]),
    trial: Number(/trial (\d+)/.exec(row.note)![1]),
  };
}

function restrictionScene(): NodeScene {
  const run = "restriction";
  const vote = rejectedVote();
  const prefix = new RegExp(`^trial ${vote.trial}\\b`);
  const rows = runRows(run).filter((row) => prefix.test(row.note));
  const killed = rows.find((row) => row.value === "killed")!.node.replace("rf-", "");
  const status = (id: string) =>
    parseStatus(
      rows.find(
        (row) =>
          row.metric === "status" && row.node === `rf-${id}` && /before the kill/.test(row.note),
      )!.value,
    );
  const won = rows.find((row) => row.metric === "new leader")!;
  const winner = won.node.replace("rf-", "");
  // The status poll still read term 2; the winner's log names the term it leads.
  const newTerm = Number(
    /became leader at term (\d+)/.exec(
      rows.find((row) => row.node === `rf-${winner}` && /became leader/.test(row.value))!.value,
    )![1],
  );
  const ids = ["e1", "e2", "e3"];
  const stale = vote.candidate;
  const s = (id: string) => status(id);
  return {
    id: "restriction",
    kind: "nodes",
    frames: [
      {
        members: ids.map((id) =>
          member(id, id === killed ? "leader" : "follower", s(id), id === stale ? "cut" : "up"),
        ),
        caption: {
          id: "behind",
          args: { node: stale, index: s(stale).index, lead: s(killed).index },
        },
      },
      {
        members: ids.map((id) =>
          id === killed ? member(id, "none", s(id), "down") : member(id, "follower", s(id)),
        ),
        caption: { id: "killedHealed", args: { node: killed, stale } },
      },
      {
        members: ids.map((id) =>
          id === killed ? member(id, "none", s(id), "down") : member(id, "follower", s(id)),
        ),
        caption: {
          id: "rejected",
          args: {
            voter: vote.voter,
            candidate: stale,
            vIndex: vote.voterIndex,
            cIndex: vote.candidateIndex,
          },
          tone: "fail",
        },
        message: { from: stale, to: [vote.voter], tone: "fail" },
      },
      {
        members: ids.map((id) =>
          id === killed
            ? member(id, "none", s(id), "down")
            : member(id, id === winner ? "leader" : "follower", {
                term: newTerm,
                index: s(winner).index,
              }),
        ),
        caption: {
          id: "elected",
          args: { node: winner, term: newTerm, ms: Math.round(msIn(won.note)) },
          tone: "probe",
        },
        message: { from: winner, to: [stale], tone: "probe" },
      },
    ],
  };
}

function learnerScene(): NodeScene {
  const run = "learner";
  const leader = recorded(run, "role").node.replace("rf-", "");
  const before = (id: string) => statusOf(run, id, /before the change/);
  const after = (id: string) => statusOf(run, id, /after the promotion/);
  const voters = ["e1", "e2", "e3"];
  const role = (id: string): Role => (id === leader ? "leader" : "follower");
  const promote = runRows(run).filter((row) => row.metric === "member promote");
  const snapshot = runRows(run).find((row) => /restored snapshot/.test(row.value))!;
  const snapshotIndex = Number(/index: (\d+)/.exec(snapshot.value)![1]);
  const put = recorded(run, "respond");
  const paused = recorded(run, "event", /^docker pause$/)
    .node.split(",")
    .map((n) => n.replace("rf-", ""));
  const newLeader = after("e1").leader;
  // While e4 joins, only the leader's index is known: it sent a snapshot at that index.
  const during = (id: string, state: MemberState = "up") =>
    member(
      id,
      role(id),
      { term: before(id).term, index: id === leader ? snapshotIndex : undefined },
      state,
    );
  return {
    id: "learner",
    kind: "nodes",
    frames: [
      {
        members: [
          ...voters.map((id) => member(id, role(id), before(id))),
          member("e4", "learner", undefined, "absent"),
        ],
        caption: { id: "added", args: { result: promote[0]!.value }, tone: "block" },
      },
      {
        members: [
          ...voters.map((id) => during(id)),
          member("e4", "learner", { term: before(leader).term, index: snapshotIndex }),
        ],
        caption: { id: "snapshot", args: { node: leader, index: snapshotIndex } },
        message: { from: leader, to: ["e4"], tone: "on" },
      },
      {
        members: [
          ...voters.map((id) => during(id, paused.includes(id) ? "paused" : "up")),
          member("e4", "learner", { term: before(leader).term, index: snapshotIndex }),
        ],
        caption: { id: "learnerPut", args: { node: leader, result: put.value }, tone: "fail" },
        message: { from: leader, to: ["e4"], tone: "fail" },
      },
      {
        members: [...voters, "e4"].map((id) =>
          member(id, id === newLeader ? "leader" : "follower", after(id)),
        ),
        caption: {
          id: "promoted",
          args: { result: promote.at(-1)!.value, leader: newLeader },
          tone: "probe",
        },
      },
    ],
  };
}

export const SCENES: Record<SceneId, Scene> = {
  replicate: replicateScene(),
  election: electionScene(),
  timeouts: timeoutsScene(),
  commit: commitScene(),
  conflict: conflictScene(),
  restriction: restrictionScene(),
  learner: learnerScene(),
};

/** Each frame plays for `frameMs`; the last one holds for `holdMs`. */
export const SCENE_TIMING = { frameMs: 1_200, holdMs: 2_200 } as const;

export function playMs(frames: number, frameMs: number = SCENE_TIMING.frameMs) {
  return frames * frameMs;
}

/** Frame index at `elapsed` ms into the loop. */
export function stepAt(count: number, elapsed: number, frameMs: number = SCENE_TIMING.frameMs) {
  return Math.min(count - 1, Math.floor(elapsed / frameMs));
}

export const THUMBNAIL_SCENE: SceneId = "election";

export const THUMBNAIL_SCENARIO = {
  frameMs: 1_100,
  holdMs: 2_000,
  get periodMs() {
    return playMs((SCENES[THUMBNAIL_SCENE] as NodeScene).frames.length, this.frameMs) + this.holdMs;
  },
  /** Reduced motion: the end, e3 leading at term 3. */
  get stillAtMs() {
    return playMs((SCENES[THUMBNAIL_SCENE] as NodeScene).frames.length, this.frameMs) + 100;
  },
};
