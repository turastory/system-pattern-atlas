import {
  STEP_MS,
  type Actor,
  type EventKind,
  type Outcome,
  type Trace,
} from "@/entities/pattern/catalog/transactional-outbox/simulation";
import type { Packet, Tone } from "@/shared/sim/visuals";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

export const ACTORS: readonly Actor[] = ["service", "db", "relay", "broker", "consumer"];

export const OUTCOME_TONE: Record<Outcome, Tone> = {
  consistent: "ok",
  "rolled-back": "reject",
  lost: "fail",
  phantom: "fail",
  "duplicate-applied": "fail",
  "duplicate-ignored": "warn",
};

/** Which hop each step travels while it runs. Steps without a hop draw no packet. */
const HOPS: Partial<Record<EventKind, readonly [Actor, Actor]>> = {
  insert: ["service", "db"],
  commit: ["service", "db"],
  "publish-direct": ["service", "broker"],
  poll: ["db", "relay"],
  "read-log": ["db", "relay"],
  publish: ["relay", "broker"],
  "mark-sent": ["relay", "db"],
  consume: ["broker", "consumer"],
};

/** Packets for steps in progress at `now`: each step moves along its hop during its STEP_MS. */
export function packetsFor(trace: Trace, now: number): Packet[] {
  return trace.events.flatMap((event, index): Packet[] => {
    const hop = HOPS[event.kind];
    if (!hop) return [];
    const progress = (now - (event.at - STEP_MS)) / STEP_MS;
    if (progress < 0 || progress >= 1) return [];
    // A second copy of the message travels in amber.
    const tone: Tone = (event.offset ?? 0) > 0 ? "warn" : "ok";
    return [{ id: index, from: hop[0], to: hop[1], progress, tone }];
  });
}
