/**
 * Paxos as recorded runs (research/verify/paxos, copied to recordedRuns.ts): three acceptors from
 * site/src/snippets/paxos serving over HTTP in containers, and a driver on the host playing two
 * proposers. Each scene replays one case step by step: which requests a proposer sent, what each
 * acceptor answered, and what a learner found chosen. The acceptors' promised and accepted
 * proposals on the stage follow from their recorded answers; every answer shown is a recorded row.
 *
 * Thumbnail scenario (the "repropose" scene):
 * - P1 prepares 1.1 with all three acceptors; its accept request for A reaches a1 and a2 only.
 * - P2, with its own value B, prepares 1.2 with a2 and a3; a2 reports 1.1=A.
 * - P2 gives up B and has a2 and a3 accept A, so A stays the chosen value.
 */
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/paxos/recordedRuns";

export type SceneId = "basic" | "oneDown" | "broken" | "repropose" | "restart" | "duel" | "multi";

const RUN: Record<SceneId, string> = {
  basic: "paxos/basic",
  oneDown: "paxos/one-down",
  broken: "paxos/broken",
  repropose: "paxos/repropose",
  restart: "paxos/restart",
  duel: "paxos/duel",
  multi: "paxos/multi",
};

export function runRows(scene: SceneId): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === RUN[scene]);
}

export const ACCEPTORS = ["a1", "a2", "a3"] as const;
export type AcceptorId = (typeof ACCEPTORS)[number];
export type ProposerId = "P1" | "P2";

/** How an acceptor answered: a promise, an acceptance, a refusal, or nothing. */
export type Answer = "promise" | "accepted" | "refused" | "none";

export function answerOf(value: string): Answer {
  if (value.startsWith("promise")) return "promise";
  if (value === "accepted") return "accepted";
  if (value.startsWith("refused")) return "refused";
  return "none";
}

export interface AcceptorView {
  readonly id: AcceptorId;
  readonly up: boolean;
  /** Highest ballot promised, e.g. "1.2". */
  readonly promised?: string;
  /** Highest proposal accepted, e.g. "1.1=A". */
  readonly accepted?: string;
  /** Restarted in this step (the scene marks it). */
  readonly restarted?: boolean;
}

export interface ProposerView {
  readonly id: ProposerId;
  /** The ballot of its latest request. */
  readonly ballot?: string;
  /** The value it proposed or will propose. */
  readonly value?: string;
  readonly stopped: boolean;
}

export interface Request {
  readonly from: ProposerId;
  /** "prepare" or "accept". */
  readonly phase: "prepare" | "accept";
  readonly ballot: string;
  readonly value?: string;
  readonly answers: readonly { readonly to: AcceptorId; readonly answer: Answer }[];
}

export interface Frame {
  readonly step: number;
  readonly acceptors: readonly AcceptorView[];
  readonly proposers: readonly ProposerView[];
  readonly request?: Request;
  /** An acceptor stopped, started or restarted, or a proposer stopped, in this step. */
  readonly event?: { readonly node: string; readonly verb: string };
  /** What a learner found chosen after this step ("none" when nothing). */
  readonly chosen?: readonly string[];
  /** P2 gave up its own value for one an acceptor reported (or ignored it). */
  readonly decision?: {
    readonly proposer: ProposerId;
    readonly value: string;
    readonly own: string;
  };
  /** The proposer could not start phase 2: fewer promises than a majority. */
  readonly blocked?: boolean;
  /** Steps left out of the scene just before this frame. */
  readonly skipped?: number;
}

export interface NodeScene {
  readonly id: SceneId;
  readonly kind: "nodes";
  readonly frames: readonly Frame[];
}

export interface CountScene {
  readonly id: SceneId;
  readonly kind: "count";
  /** Requests for five values: both phases each, then a leader with one phase 1. */
  readonly basic: number;
  readonly leader: number;
  readonly acceptors: number;
  readonly values: number;
}

export type Scene = NodeScene | CountScene;

/** Replays a case's rows into one frame per recorded step. */
export function framesOf(rows: readonly RecordedRow[]): Frame[] {
  const acceptors = new Map<AcceptorId, AcceptorView>(
    ACCEPTORS.map((id) => [id, { id, up: true }]),
  );
  const proposers = new Map<ProposerId, ProposerView>();
  const steps = [...new Set(rows.map((row) => row.step))].sort((a, b) => a - b);
  return steps.map((step) => {
    const here = rows.filter((row) => row.step === step);
    for (const id of ACCEPTORS) acceptors.set(id, { ...acceptors.get(id)!, restarted: false });
    let request: Request | undefined;
    let event: Frame["event"];
    let decision: Frame["decision"];
    let blocked = false;
    const chosen: string[] = [];
    const requests = here.filter((row) => /^(prepare|accept) /.test(row.metric));
    if (requests.length > 0) {
      const [phase, ballot, value] = requests[0]!.metric.split(" ") as [
        "prepare" | "accept",
        string,
        string | undefined,
      ];
      const from = requests[0]!.note as ProposerId;
      const answers = requests.map((row) => ({
        to: row.node as AcceptorId,
        answer: answerOf(row.value),
      }));
      for (const { to, answer } of answers) {
        const current = acceptors.get(to)!;
        if (answer === "promise") acceptors.set(to, { ...current, promised: ballot });
        if (answer === "accepted")
          acceptors.set(to, { ...current, promised: ballot, accepted: `${ballot}=${value}` });
      }
      request = { from, phase, ballot, value, answers };
      const proposer = proposers.get(from);
      proposers.set(from, { id: from, ballot, value: value ?? proposer?.value, stopped: false });
    }
    for (const row of here) {
      if (row.metric === "event") {
        event = { node: row.node, verb: row.value };
        if (row.node.startsWith("a")) {
          const id = row.node as AcceptorId;
          acceptors.set(id, {
            ...acceptors.get(id)!,
            up: row.value !== "stop",
            restarted: row.value === "restart",
          });
        } else {
          const id = row.node as ProposerId;
          proposers.set(id, { ...(proposers.get(id) ?? { id }), stopped: true });
        }
      }
      if (row.metric === "value") {
        const id = row.node as ProposerId;
        const own = /own value (\w+)/.exec(row.note)?.[1] ?? row.value;
        proposers.set(id, { ...(proposers.get(id) ?? { id, stopped: false }), value: row.value });
        if (id === "P2") decision = { proposer: id, value: row.value, own };
      }
      if (row.metric === "chosen") chosen.push(row.value);
      if (row.metric === "phase 2") blocked = true;
    }
    return {
      step,
      acceptors: ACCEPTORS.map((id) => acceptors.get(id)!),
      proposers: [...proposers.values()].sort((a, b) => a.id.localeCompare(b.id)),
      request,
      event,
      decision,
      chosen: chosen.length > 0 ? chosen : undefined,
      blocked,
    };
  });
}

/** The duel shows its first two rounds and its end; the rounds between are skipped. */
const DUEL_STEPS = [1, 2, 3, 4, 5, 18, 19, 20];

function nodeScene(id: SceneId, keep?: readonly number[]): NodeScene {
  const all = framesOf(runRows(id));
  if (!keep) return { id, kind: "nodes", frames: all };
  const frames = all
    .filter((frame) => keep.includes(frame.step))
    .map((frame, index, kept) => {
      const before = index === 0 ? 0 : kept[index - 1]!.step;
      const skipped = frame.step - before - 1;
      return skipped > 0 ? { ...frame, skipped } : frame;
    });
  return { id, kind: "nodes", frames };
}

function countScene(): CountScene {
  const counts = runRows("multi").filter((row) => row.metric === "requests");
  return {
    id: "multi",
    kind: "count",
    basic: Number(counts[0]!.value),
    leader: Number(counts[1]!.value),
    acceptors: ACCEPTORS.length,
    values: 5,
  };
}

export const SCENES: Record<SceneId, Scene> = {
  basic: nodeScene("basic"),
  oneDown: nodeScene("oneDown"),
  broken: nodeScene("broken"),
  repropose: nodeScene("repropose"),
  restart: nodeScene("restart"),
  duel: nodeScene("duel", DUEL_STEPS),
  multi: countScene(),
};

/** Each frame plays for `frameMs`; the last one holds for `holdMs`. */
export const SCENE_TIMING = { frameMs: 800, holdMs: 2_200 } as const;

export function playMs(frames: number, frameMs: number = SCENE_TIMING.frameMs) {
  return frames * frameMs;
}

/** Frame index at `elapsed` ms into the loop. */
export function stepAt(count: number, elapsed: number, frameMs: number = SCENE_TIMING.frameMs) {
  return Math.min(count - 1, Math.floor(elapsed / frameMs));
}

/** Within a frame, the acceptors answer in the second half. */
export function answeredAt(count: number, elapsed: number, frameMs: number = SCENE_TIMING.frameMs) {
  if (elapsed >= count * frameMs) return true;
  return elapsed % frameMs >= frameMs / 2;
}

export const THUMBNAIL_SCENE: SceneId = "repropose";

export const THUMBNAIL_SCENARIO = {
  frameMs: 750,
  holdMs: 2_200,
  get periodMs() {
    return playMs((SCENES[THUMBNAIL_SCENE] as NodeScene).frames.length, this.frameMs) + this.holdMs;
  },
  /** Reduced motion: the end, A chosen again by a2 and a3. */
  get stillAtMs() {
    return playMs((SCENES[THUMBNAIL_SCENE] as NodeScene).frames.length, this.frameMs) + 100;
  },
};
