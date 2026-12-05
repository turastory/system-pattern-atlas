/**
 * Quorums as recorded runs (research/verify/quorum, copied to recordedRuns.ts): a 3-node
 * Cassandra 5.0 cluster at consistency levels ONE, QUORUM, ALL and ANY with nodes stopped, and
 * etcd 3.6 clusters of 3, 4 and 5 members with members stopped or split off. Each scene is a
 * few frames: which nodes are up, what each holds, and one request with its recorded answer.
 * Node states and the values the nodes hold follow from the recorded writes and events; every
 * answer shown is a recorded row.
 *
 * Thumbnail scenario (the "overlap" scene):
 * - Three replicas hold v1. c3 is down while v2 is written at QUORUM, so c1 and c2 take it.
 * - c3 comes back with v1 and c2 goes down.
 * - A QUORUM read through c3 asks c3 and c1, meets v2 on c1 and returns v2.
 */
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/quorum/recordedRuns";

export type SceneId = "overlap" | "stale" | "levels" | "even" | "hinted" | "serializable";
export type Tone = "on" | "fail" | "block" | "probe";

export function runRows(run: string): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === run);
}

/** The first row of `run` with this metric (and step when given). */
export function recorded(run: string, metric: string, step?: number): RecordedRow {
  const found = runRows(run).find(
    (row) => row.metric === metric && (step === undefined || row.step === step),
  );
  if (!found) throw new Error(`no recorded row ${run} ${metric} ${step ?? ""}`);
  return found;
}

/** Whether a recorded answer is a refusal (Unavailable, a timeout or another error). */
export function isRefusal(value: string): boolean {
  return /^(Unavailable|Timeout|Error)/.test(value);
}

/** The answer as shown on the stage: the error class, or the value itself. */
export function shortAnswer(value: string): string {
  if (value.startsWith("Unavailable")) return "Unavailable";
  if (value.includes("deadline exceeded")) return "timeout";
  if (value.startsWith("Error")) return "error";
  return value;
}

export type NodeState = "up" | "down" | "cut";

export interface NodeView {
  readonly id: string;
  readonly state: NodeState;
  /** What the node holds for the key, when the scene shows it. */
  readonly value?: string;
  /** A write kept for this node by another one (Cassandra hint). */
  readonly hint?: string;
}

export interface Request {
  /** The node the client sent it to (the coordinator). */
  readonly via: string;
  /** Nodes the answer came from, highlighted while the request runs. */
  readonly touches: readonly string[];
  /** The request, e.g. "write QUORUM v2"; the level is the recorded metric's. */
  readonly label: string;
  /** The recorded answer. */
  readonly answer: string;
  readonly tone: Tone;
}

export interface Frame {
  readonly nodes: readonly NodeView[];
  readonly request?: Request;
  /** Draw a split line after this many nodes. */
  readonly splitAfter?: number;
}

export interface NodeScene {
  readonly id: SceneId;
  readonly kind: "nodes";
  readonly frames: readonly Frame[];
}

export interface GridCell {
  readonly text: string;
  readonly tone: Tone;
}

export interface GridScene {
  readonly id: SceneId;
  readonly kind: "grid";
  /** Column ids; the stage puts the words on them. */
  readonly columns: readonly string[];
  readonly rows: readonly { readonly label: string; readonly cells: readonly GridCell[] }[];
}

export type Scene = NodeScene | GridScene;

const C = ["c1", "c2", "c3"] as const;
const nodes = (
  values: Record<string, string | undefined>,
  states: Partial<Record<string, NodeState>> = {},
  hints: Partial<Record<string, string>> = {},
  ids: readonly string[] = C,
): NodeView[] =>
  ids.map((id) => ({ id, state: states[id] ?? "up", value: values[id], hint: hints[id] }));

/** A request whose answer is the recorded row at `step`. */
function request(
  run: string,
  step: number,
  via: string,
  touches: readonly string[],
  label: string,
  good: Tone = "on",
): Request {
  const row = runRows(run).find((item) => item.step === step && item.metric !== "event")!;
  if (!row) throw new Error(`no request row ${run} ${step}`);
  return { via, touches, label, answer: row.value, tone: isRefusal(row.value) ? "fail" : good };
}

function overlapScene(): NodeScene {
  const run = "cassandra-overlap";
  const v1 = { c1: "v1", c2: "v1", c3: "v1" };
  const v2 = { c1: "v2", c2: "v2", c3: "v1" };
  return {
    id: "overlap",
    kind: "nodes",
    frames: [
      { nodes: nodes(v1), request: request(run, 1, "c1", C, "write ALL v1") },
      {
        nodes: nodes(v2, { c3: "down" }),
        request: request(run, 3, "c1", ["c1", "c2"], "write QUORUM v2"),
      },
      { nodes: nodes(v2, { c2: "down" }) },
      {
        nodes: nodes(v2, { c2: "down" }),
        request: request(run, 9, "c3", ["c3", "c1"], "read QUORUM", "probe"),
      },
    ],
  };
}

function staleScene(): NodeScene {
  const run = "cassandra-overlap";
  const v2 = { c1: "v2", c2: "v2", c3: "v1" };
  return {
    id: "stale",
    kind: "nodes",
    frames: [
      { nodes: nodes(v2, { c3: "down" }) },
      { nodes: nodes(v2, { c1: "down", c2: "down" }) },
      {
        nodes: nodes(v2, { c1: "down", c2: "down" }),
        request: request(run, 6, "c3", ["c3"], "read ONE", "block"),
      },
      {
        nodes: nodes(v2, { c1: "down", c2: "down" }),
        request: request(run, 7, "c3", ["c3"], "read QUORUM"),
      },
    ],
  };
}

export const LEVELS = ["ONE", "QUORUM", "ALL"] as const;

function levelsScene(): GridScene {
  const run = "cassandra-levels";
  const rows = runRows(run);
  return {
    id: "levels",
    kind: "grid",
    columns: [...LEVELS],
    rows: [0, 1, 2].map((down) => ({
      label: String(down),
      cells: LEVELS.map((level) => {
        const write = rows.find(
          (row) => row.metric === `write ${level}` && row.note === `nodes down ${down}`,
        )!;
        const read = rows.find(
          (row) => row.metric === `read ${level}` && row.note === `nodes down ${down}`,
        )!;
        const ok = !isRefusal(write.value) && !isRefusal(read.value);
        return { text: ok ? "OK" : shortAnswer(write.value), tone: ok ? "on" : "fail" };
      }),
    })),
  };
}

/** The put after `stopped` members were stopped, in an etcd cluster of `members`. */
export function etcdStopped(members: number, stopped: number): RecordedRow | undefined {
  return runRows(`etcd-${members}`).find((row) => row.metric === `put stopped ${stopped}`);
}

function evenScene(): GridScene {
  const cell = (row: RecordedRow | undefined): GridCell =>
    row
      ? { text: shortAnswer(row.value), tone: isRefusal(row.value) ? "fail" : "on" }
      : { text: "", tone: "on" };
  const split = runRows("etcd-4").filter((row) => row.metric === "put after split");
  const splitOk = split.some((row) => !isRefusal(row.value));
  return {
    id: "even",
    kind: "grid",
    columns: ["stop1", "stop2", "split"],
    rows: [3, 4, 5].map((members) => ({
      label: String(members),
      cells: [
        cell(etcdStopped(members, 1)),
        cell(etcdStopped(members, 2)),
        members === 4
          ? { text: splitOk ? "OK" : "timeout", tone: splitOk ? "on" : "fail" }
          : { text: "", tone: "on" },
      ],
    })),
  };
}

function hintedScene(): NodeScene {
  const run = "cassandra-any";
  const down = { c3: "down" as const };
  return {
    id: "hinted",
    kind: "nodes",
    frames: [
      { nodes: nodes({}, down), request: request(run, 2, "c1", [], "write ONE") },
      {
        nodes: nodes({}, down, { c1: "any" }),
        request: request(run, 3, "c1", ["c1"], "write ANY any", "block"),
      },
      { nodes: nodes({}, down, { c1: "any" }), request: request(run, 4, "c1", [], "read ONE") },
      {
        nodes: nodes({ c3: "any" }),
        request: request(run, 6, "c1", ["c3"], "read ONE", "probe"),
      },
    ],
  };
}

const E = ["e1", "e2", "e3"] as const;

function serializableScene(): NodeScene {
  const run = "etcd-3";
  const v1 = { e1: "v1", e2: "v1", e3: "v1" };
  const v2 = { e1: "v1", e2: "v2", e3: "v2" };
  const cut = { e1: "cut" as const };
  return {
    id: "serializable",
    kind: "nodes",
    frames: [
      { nodes: nodes(v1, {}, {}, E), request: request(run, 20, "e2", E, "put x v1") },
      {
        nodes: nodes(v2, cut, {}, E),
        splitAfter: 1,
        request: request(run, 22, "e2", ["e2", "e3"], "put x v2"),
      },
      {
        nodes: nodes(v2, cut, {}, E),
        splitAfter: 1,
        request: request(run, 23, "e1", ["e1"], "get --consistency=s", "block"),
      },
      {
        nodes: nodes(v2, cut, {}, E),
        splitAfter: 1,
        request: request(run, 24, "e1", ["e1"], "get --consistency=l"),
      },
    ],
  };
}

export const SCENES: Record<SceneId, Scene> = {
  overlap: overlapScene(),
  stale: staleScene(),
  levels: levelsScene(),
  even: evenScene(),
  hinted: hintedScene(),
  serializable: serializableScene(),
};

/** Scene loop: frames play over `playMs`, then the last one holds. */
export const SCENE_TIMING = { playMs: 6_400, holdMs: 2_400 } as const;

/** Frame index (node scenes) or rows revealed (grid scenes) at `elapsed` ms into the loop. */
export function stepAt(count: number, elapsed: number, playMs: number = SCENE_TIMING.playMs) {
  return Math.min(count - 1, Math.floor((elapsed / playMs) * count));
}

/** Within a frame, the request answers in the second half. */
export function answeredAt(count: number, elapsed: number, playMs: number = SCENE_TIMING.playMs) {
  if (elapsed >= playMs) return true;
  const share = (elapsed / playMs) * count;
  return share - Math.floor(share) >= 0.5;
}

export const THUMBNAIL_SCENE: SceneId = "overlap";

export const THUMBNAIL_SCENARIO = {
  playMs: 4_800,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, the QUORUM read returning v2. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
