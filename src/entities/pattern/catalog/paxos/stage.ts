import type {
  AcceptorId,
  Answer,
  Frame,
  ProposerId,
} from "@/entities/pattern/catalog/paxos/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** Tone of an acceptor's answer: promises in ink, acceptances blue, refusals red, silence grey. */
export function answerTone(answer: Answer): Tone {
  if (answer === "promise") return "on";
  if (answer === "accepted") return "probe";
  if (answer === "refused") return "fail";
  return "idle";
}

/** The answer `acceptor` gave in this frame, if the frame's request went to it. */
export function answerFrom(frame: Frame, acceptor: AcceptorId): Answer | undefined {
  return frame.request?.answers.find((item) => item.to === acceptor)?.answer;
}

/** Centre x of acceptor `index` of three, spread between `x0` and `x1`. */
export function acceptorX(index: number, x0: number, x1: number): number {
  return x0 + (index * (x1 - x0)) / 2;
}

/** Centre x of a proposer: P1 left of centre, P2 right, a lone proposer in the middle. */
export function proposerX(id: ProposerId, count: number, centre: number, gap: number): number {
  if (count === 1) return centre;
  return id === "P1" ? centre - gap / 2 : centre + gap / 2;
}

/** The tone of the outcome line: red for two chosen values, amber for a stall, blue otherwise. */
export function outcomeTone(scene: string): Tone {
  if (scene === "broken") return "fail";
  if (scene === "duel" || scene === "oneDown") return "block";
  return "probe";
}
