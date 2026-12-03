import {
  type Copy,
  type HedgedRequestsSimulation,
  type ReplicaId,
} from "@/entities/pattern/catalog/hedged-requests/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** Model ms per real ms: scenes and the card play the model slower than real time. */
export const TIME_SCALE = 0.35;

/** A copy on the stage: on its way out, waiting or working at a replica, or on its way back. */
export interface CopyMark {
  readonly id: number;
  readonly replica: ReplicaId;
  readonly phase: "out" | "wait" | "back";
  /** Progress along the lane for "out" and "back", 0 at the client end for "out". */
  readonly t: number;
  /** Place in the replica's line for "wait": 0 is next to the replica. */
  readonly slot: number;
  /** The first send is "on", a hedge "probe". */
  readonly tone: Tone;
}

const copyTone = (copy: Copy): Tone => (copy.attempt === 1 ? "on" : "probe");

export function copyMarks(sim: HedgedRequestsSimulation): CopyMark[] {
  const { hopMs } = sim.params;
  const marks: CopyMark[] = [];
  const line: Record<ReplicaId, number> = { A: 0, B: 0, C: 0 };
  for (const copy of sim.copies) {
    const tone = copyTone(copy);
    if (copy.state === "out") {
      const t = Math.min(1, (sim.now - copy.sentAt) / hopMs);
      marks.push({ id: copy.id, replica: copy.replica, phase: "out", t, slot: 0, tone });
    } else if (copy.state === "queued" || copy.state === "running") {
      const slot = line[copy.replica];
      line[copy.replica] += 1;
      marks.push({ id: copy.id, replica: copy.replica, phase: "wait", t: 1, slot, tone });
    } else if (copy.state === "back" && copy.doneAt !== null) {
      const t = Math.min(1, Math.max(0, (sim.now - copy.doneAt) / hopMs));
      marks.push({ id: copy.id, replica: copy.replica, phase: "back", t, slot: 0, tone });
    }
  }
  return marks;
}

/** What each replica is doing now, for its tone and label. */
export function replicaState(
  sim: HedgedRequestsSimulation,
  replica: ReplicaId,
): "ok" | "paused" | "slow" {
  if (sim.isPaused(replica)) return "paused";
  return sim.speed() < 1 ? "slow" : "ok";
}

export const REPLICA_TONE: Record<"ok" | "paused" | "slow", Tone | undefined> = {
  ok: undefined,
  paused: "fail",
  slow: "block",
};

/** One read as a bar: its latency so far (still waiting) or final, and who answered. */
export interface LatencyBar {
  readonly id: number;
  readonly startAt: number;
  readonly latencyMs: number;
  readonly done: boolean;
  /** Answered by the first send ("on"), by a hedge ("probe"), or still waiting ("idle"). */
  readonly tone: Tone;
  readonly hedged: boolean;
}

export function latencyBars(sim: HedgedRequestsSimulation): LatencyBar[] {
  return sim.reads.map((read) => {
    const done = read.doneAt !== null;
    return {
      id: read.id,
      startAt: read.startAt,
      latencyMs: (read.doneAt ?? sim.now) - read.startAt,
      done,
      tone: !done ? "idle" : read.wonBy === 1 ? "on" : "probe",
      hedged: read.copies > 1,
    };
  });
}
