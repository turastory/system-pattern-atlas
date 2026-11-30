import {
  crashPointsFor,
  RESTART_MS,
  STEP_MS,
  type Actor,
  type Mode,
  type Outcome,
  type StageState,
  type StepId,
  type Trace,
} from "@/entities/pattern/catalog/transactional-outbox/simulation";
import type { GlyphKind } from "@/shared/sim/diagram";
import type { Role, Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

export const ACTORS: readonly Actor[] = ["service", "db", "relay", "broker", "consumer"];

export const ACTOR_ROLE: Record<Actor, Role> = {
  service: "service",
  db: "store",
  relay: "worker",
  broker: "queue",
  consumer: "worker",
};

export const ACTOR_GLYPH: Record<Actor, GlyphKind> = {
  service: "service",
  db: "database",
  relay: "worker",
  broker: "queue",
  consumer: "worker",
};

export const OUTCOME_TONE: Record<Outcome, Tone> = {
  consistent: "on",
  "rolled-back": "block",
  lost: "fail",
  phantom: "fail",
  "duplicate-applied": "fail",
  "duplicate-ignored": "block",
};

export const isOutboxMode = (mode: Mode) => mode === "outbox-polling" || mode === "outbox-cdc";

/** The wires of the diagram. */
export type Hop = "write" | "direct" | "read" | "mark" | "publish" | "consume";

/** Which wire each step travels while it runs. Steps inside one process have none. */
export const STEP_HOP: Record<StepId, Hop | null> = {
  insert: "write",
  commit: "write",
  "publish-direct": "direct",
  poll: "read",
  "read-log": "read",
  publish: "publish",
  "mark-sent": "mark",
  "store-position": null,
  consume: "consume",
  "commit-offset": null,
};

/** Wires a mode uses; the others are drawn faded. */
export function hopsFor(mode: Mode): readonly Hop[] {
  if (mode === "outbox-polling") return ["write", "read", "mark", "publish", "consume"];
  if (mode === "outbox-cdc") return ["write", "read", "publish", "consume"];
  return ["write", "direct", "consume"];
}

/** The steps of a mode in order; their position plus one is the number on the stage. */
export function stepsFor(mode: Mode): readonly StepId[] {
  return crashPointsFor(mode).filter((point): point is StepId => point !== "none");
}

export interface MovingPacket {
  readonly id: number;
  readonly hop: Hop;
  readonly step: StepId;
  /** Share of the wire travelled, 0 to 1. */
  readonly t: number;
  /** Ink for the first copy of the message, amber for a second copy. */
  readonly tone: Tone;
}

const isStep = (kind: string): kind is StepId => kind in STEP_HOP;

/** Steps in progress at `now`: each step runs during the STEP_MS before its event. */
export function activeSteps(
  trace: Trace,
  now: number,
): { readonly id: number; readonly step: StepId; readonly t: number; readonly tone: Tone }[] {
  return trace.events.flatMap((event, id) => {
    if (!isStep(event.kind)) return [];
    const t = (now - (event.at - STEP_MS)) / STEP_MS;
    if (t < 0 || t >= 1) return [];
    const tone: Tone = (event.offset ?? 0) > 0 ? "block" : "on";
    return [{ id, step: event.kind, t, tone }];
  });
}

/** Packets moving on wires at `now`. */
export function packetsFor(trace: Trace, now: number): MovingPacket[] {
  return activeSteps(trace, now).flatMap((active) => {
    const hop = STEP_HOP[active.step];
    return hop ? [{ ...active, hop }] : [];
  });
}

/** Tone of each wire: the strongest tone of the packets on it. */
export function hopTones(packets: readonly MovingPacket[]): Partial<Record<Hop, Tone>> {
  const tones: Partial<Record<Hop, Tone>> = {};
  for (const packet of packets) {
    if (tones[packet.hop] !== "block") tones[packet.hop] = packet.tone;
  }
  return tones;
}

/** When the run crashes, if it does: the crash event's time and actor. */
export function crashOf(trace: Trace): { readonly at: number; readonly actor: Actor } | null {
  const crash = trace.events.find((event) => event.kind === "crash");
  return crash ? { at: crash.at, actor: crash.actor } : null;
}

/**
 * Share of the restart wait still left for a down actor (1 right after the crash, 0 at the
 * restart), or null when it isn't down or never restarts (the order service).
 */
export function restartLeft(trace: Trace, state: StageState, actor: Actor, now: number) {
  if (!state.down.includes(actor)) return null;
  const restart = trace.events.find(
    (event) => event.kind === "restart" && event.actor === actor && event.at > now,
  );
  return restart ? Math.min(1, Math.max(0, (restart.at - now) / RESTART_MS)) : null;
}

/** The order row: dashed while the transaction is open, amber once rolled back. */
export function orderCell(state: StageState): { tone: Tone | null; dashed: boolean } {
  if (state.order === "none") return { tone: null, dashed: false };
  if (state.order === "pending") return { tone: null, dashed: true };
  return { tone: state.order === "rolled-back" ? "block" : "on", dashed: false };
}

/** The outbox row, the same way. */
export function outboxCell(state: StageState): { tone: Tone | null; dashed: boolean } {
  if (state.outbox === "none") return { tone: null, dashed: false };
  if (state.outbox === "pending") return { tone: null, dashed: true };
  return { tone: state.outbox === "rolled-back" ? "block" : "on", dashed: false };
}

/** Topic copies as cells: the first ink grey, later copies amber. */
export function topicCells(state: StageState): Tone[] {
  return Array.from({ length: state.topic }, (_, offset) => (offset > 0 ? "block" : "on"));
}
