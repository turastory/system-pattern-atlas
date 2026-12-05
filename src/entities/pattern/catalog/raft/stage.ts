import type { MemberView, Role, SceneId } from "@/entities/pattern/catalog/raft/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** Centre x of member `index` of `count`, spread evenly between `x0` and `x1`. */
export function memberX(index: number, count: number, x0: number, x1: number): number {
  if (count === 1) return (x0 + x1) / 2;
  return x0 + (index * (x1 - x0)) / (count - 1);
}

/** Outline tone of a member: the leader in blue, a candidate in amber, others in ink. */
export function roleTone(role: Role): Tone {
  if (role === "leader") return "probe";
  if (role === "candidate") return "block";
  return "on";
}

/** Whether a member is drawn faded and dashed: killed, cut off, paused or not started. */
export function isFaded(view: MemberView): boolean {
  return view.state !== "up";
}

/** The band where a randomized election timeout falls: [timeout, 2 x timeout). */
export function timeoutBand(election: number): readonly [number, number] {
  return [election, election * 2];
}

/** x of `ms` on an axis from 0 to `maxMs` drawn between `x0` and `x1`. */
export function timeX(ms: number, maxMs: number, x0: number, x1: number): number {
  return x0 + (Math.min(ms, maxMs) / maxMs) * (x1 - x0);
}

/** The tone of the outcome line: amber where an entry is lost or a vote refused, blue otherwise. */
export function outcomeTone(scene: SceneId): Tone {
  if (scene === "conflict" || scene === "restriction") return "block";
  return "probe";
}
