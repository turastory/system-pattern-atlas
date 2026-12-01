import {
  FIX_AT_MS,
  HORIZON_MS,
  STEP_MS,
  type Outcome,
  type StageState,
  type Trace,
} from "@/entities/pattern/catalog/dead-letter-queue/simulation";
import type { LogCell } from "@/shared/sim/logstrip";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** The numbered steps on the stage, in the order they first happen. */
export type StepId = "receive" | "delete" | "move" | "alarm" | "redrive";
export const STEP_IDS: readonly StepId[] = ["receive", "delete", "move", "alarm", "redrive"];

/** The wires: receive and delete between queue and consumer, move and redrive to and from the DLQ. */
export type Hop = "receive" | "delete" | "move" | "redrive";

export const OUTCOME_TONE: Record<Outcome, Tone> = {
  "in-order": "on",
  reordered: "block",
  parked: "block",
};

/** Number of ReceiveMessage calls the run can make: one per step up to the horizon. */
export const RECEIVE_SLOTS = HORIZON_MS / STEP_MS;

/** The boundary on the receive strip where the fix lands (before the fix step's receive). */
export const FIX_BOUNDARY = FIX_AT_MS / STEP_MS - 1;

const short = (body: string) => body.replace("m-", "");

/** Something moving on a wire: a step runs during the STEP_MS before its event. */
export interface Flight {
  readonly id: number;
  readonly hop: Hop;
  readonly t: number;
  readonly tone: Tone;
  /** A failed handling: drawn with a cross. */
  readonly failed: boolean;
}

export function flightsAt(trace: Trace, now: number): Flight[] {
  const flights: Flight[] = [];
  for (const [id, event] of trace.events.entries()) {
    const t = (now - (event.at - STEP_MS)) / STEP_MS;
    if (t < 0 || t >= 1) continue;
    if (event.kind === "processed" || event.kind === "failed") {
      const failed = event.kind === "failed";
      // Receive in the first half; a processed message's delete goes back in the second half.
      if (t < 0.5) {
        flights.push({ id, hop: "receive", t: t * 2, tone: failed ? "fail" : "on", failed });
      } else if (!failed) {
        flights.push({ id, hop: "delete", t: (t - 0.5) * 2, tone: "on", failed: false });
      }
    }
    if (event.kind === "moved") flights.push({ id, hop: "move", t, tone: "block", failed: false });
    if (event.kind === "move-task") {
      flights.push({ id, hop: "redrive", t, tone: "block", failed: false });
    }
  }
  return flights;
}

/** Steps lit at `now`: one whose event runs now, or the alarm while it fires. */
export function litSteps(trace: Trace, now: number, state: StageState): Map<StepId, Tone> {
  const lit = new Map<StepId, Tone>();
  for (const flight of flightsAt(trace, now)) {
    const step: StepId = flight.hop;
    if (!lit.has(step) || flight.tone === "fail") lit.set(step, flight.tone);
  }
  if (state.alarm) lit.set("alarm", "fail");
  return lit;
}

/** Tone of each wire: the tone of what is on it now. */
export function hopTones(flights: readonly Flight[]): Partial<Record<Hop, Tone>> {
  const tones: Partial<Record<Hop, Tone>> = {};
  for (const flight of flights) {
    if (tones[flight.hop] !== "fail") tones[flight.hop] = flight.tone;
  }
  return tones;
}

/**
 * The source queue as strip cells: a message that has failed is red, one in flight (hidden by
 * the VisibilityTimeout) is dashed, and the messages behind a failed one wait (amber).
 */
export function queueCells(state: StageState): LogCell[] {
  let behindFailure = false;
  return state.source.map((message) => {
    const failed = message.receiveCount > 0;
    const tone: Tone = failed ? "fail" : behindFailure ? "block" : "idle";
    if (failed) behindFailure = true;
    return { tone, text: message.body, dashed: message.inFlight };
  });
}

/** Whether the head of the message group is a message that has failed. */
export const groupBlocked = (state: StageState) => (state.source[0]?.receiveCount ?? 0) > 0;

/**
 * One ReceiveMessage call: what it returned and whether it also moved a message to the DLQ. An
 * empty receive is `blocked` when the queue still holds messages (the group waits behind one in
 * flight) and `empty` when the queue has none.
 */
export interface ReceiveResult {
  readonly at: number;
  readonly kind: "processed" | "failed" | "blocked" | "empty";
  readonly body?: string;
  readonly moved: boolean;
}

export function receivesOf(trace: Trace): ReceiveResult[] {
  const results: ReceiveResult[] = [];
  let movedAt = -1;
  for (const event of trace.events) {
    if (event.kind === "moved") movedAt = event.at;
    if (event.kind === "processed" || event.kind === "failed" || event.kind === "empty") {
      results.push({
        at: event.at,
        kind: event.kind === "empty" && event.state.source.length > 0 ? "blocked" : event.kind,
        ...(event.body === undefined ? {} : { body: event.body }),
        moved: movedAt === event.at,
      });
    }
  }
  return results;
}

/** A receive as a strip cell: grey processed, red failed, amber dashed blocked, grey dashed empty. */
export function receiveCell(result: ReceiveResult, withText = true): LogCell {
  const text = withText && result.body ? short(result.body) : undefined;
  if (result.kind === "processed") return { tone: "on", ...(text ? { text } : {}) };
  if (result.kind === "failed") return { tone: "fail", ...(text ? { text } : {}) };
  return { tone: result.kind === "blocked" ? "block" : "on", dashed: true };
}

/** Processed messages as cells; a redriven message that came back last is amber. */
export function processedCells(state: StageState, redriven: ReadonlySet<string>): LogCell[] {
  return state.processed.map((body) => ({
    tone: redriven.has(body) ? "block" : "on",
    text: body,
  }));
}

/** Bodies the move task sent back to the source queue. */
export function redrivenBodies(trace: Trace): Set<string> {
  const moved = new Set<string>();
  for (const event of trace.events) {
    if (event.kind === "moved" && event.body) moved.add(event.body);
  }
  return trace.events.some((event) => event.kind === "move-task") ? moved : new Set();
}

/** When m-4 waited until, clipped to `now`, and whether it is still waiting. */
export function nextWait(trace: Trace, now: number): { ms: number; done: boolean } {
  const at = trace.nextProcessedAt;
  if (at !== undefined && now >= at) return { ms: at, done: true };
  return { ms: Math.min(now, trace.endsAt), done: false };
}
