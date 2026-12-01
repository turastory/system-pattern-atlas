import {
  crashPointsFor,
  MESSAGES,
  STEP_MS,
  type Mode,
  type Outcome,
  type StageState,
  type StepId,
  type Trace,
} from "@/entities/pattern/catalog/idempotent-consumer/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

export const OUTCOME_TONE: Record<Outcome, Tone> = {
  "applied-once": "on",
  "applied-twice": "fail",
};

/** The most deliveries any run makes: three messages and one crash. */
export const DELIVERY_SLOTS = 4;

/** The wires: broker to consumer, consumer to DB (two transactions), and the ack back. */
export type Hop = "receive" | "apply" | "record" | "ack";

/** The steps of a mode in order; their position plus one is the number on the stage. */
export function stepsFor(mode: Mode): readonly StepId[] {
  return ["receive", ...crashPointsFor(mode).filter((point) => point !== "none")] as StepId[];
}

export const usesRecord = (mode: Mode) => mode === "dedup-table" || mode === "dedup-after-commit";

/** One delivery of a message to the consumer, and what the consumer did with it. */
export interface Delivery {
  readonly offset: number;
  readonly id: string;
  readonly amountCents: number;
  /** 2 for a redelivered copy. */
  readonly nth: number;
  readonly receivedAt: number;
  /** When the consumer applied or skipped it; null if it crashed before deciding. */
  readonly decidedAt: number | null;
  readonly result: "applied" | "applied-again" | "skipped" | null;
}

export function deliveriesOf(trace: Trace): Delivery[] {
  const deliveries: Delivery[] = [];
  const seen = MESSAGES.map(() => 0);
  for (const event of trace.events) {
    if (event.offset === undefined) continue;
    const message = MESSAGES[event.offset];
    if (!message) continue;
    if (event.kind === "receive") {
      seen[event.offset] = (seen[event.offset] ?? 0) + 1;
      deliveries.push({
        offset: event.offset,
        id: message.id,
        amountCents: message.amountCents,
        nth: seen[event.offset] ?? 1,
        receivedAt: event.at,
        decidedAt: null,
        result: null,
      });
      continue;
    }
    const last = deliveries.at(-1);
    if (!last || last.offset !== event.offset || last.result !== null) continue;
    if (event.kind === "apply") {
      const again = (event.state.applied[event.offset] ?? 0) > 1;
      deliveries[deliveries.length - 1] = {
        ...last,
        decidedAt: event.at,
        result: again ? "applied-again" : "applied",
      };
    }
    if (event.kind === "skip-duplicate" || event.kind === "skip-stale") {
      deliveries[deliveries.length - 1] = { ...last, decidedAt: event.at, result: "skipped" };
    }
  }
  return deliveries;
}

/** A delivery as a strip cell at `now`. */
export function deliveryCell(delivery: Delivery, now: number) {
  const decided = delivery.decidedAt !== null && now >= delivery.decidedAt;
  const result = decided ? delivery.result : null;
  const tone: Tone =
    result === "applied-again"
      ? "fail"
      : result === "skipped"
        ? "block"
        : result === "applied"
          ? "on"
          : "idle";
  return {
    tone,
    /** A skipped copy changed nothing: drawn as an empty, dashed entry. */
    dashed: result === "skipped",
    effect: result === null ? null : result === "skipped" ? 0 : delivery.amountCents,
  };
}

/** A step in progress: each step runs during the STEP_MS before its event. */
export interface ActiveStep {
  readonly id: number;
  readonly step: StepId;
  readonly t: number;
  /** Ink for a first delivery, amber for a redelivered copy, red for a second effect. */
  readonly tone: Tone;
  /** The consumer found the id (or a newer version) and wrote nothing. */
  readonly skipped: boolean;
}

export function activeSteps(trace: Trace, now: number): ActiveStep[] {
  const received = MESSAGES.map(() => 0);
  const active: ActiveStep[] = [];
  for (const [id, event] of trace.events.entries()) {
    if (event.offset !== undefined && event.kind === "receive") {
      received[event.offset] = (received[event.offset] ?? 0) + 1;
    }
    const step: StepId | null =
      event.kind === "skip-duplicate" || event.kind === "skip-stale"
        ? "apply"
        : event.kind === "receive" ||
            event.kind === "apply" ||
            event.kind === "record" ||
            event.kind === "ack"
          ? event.kind
          : null;
    if (step === null || event.offset === undefined) continue;
    const t = (now - (event.at - STEP_MS)) / STEP_MS;
    if (t < 0 || t >= 1) continue;
    const copy = (received[event.offset] ?? 0) > 1;
    const again = event.kind === "apply" && (event.state.applied[event.offset] ?? 0) > 1;
    active.push({
      id,
      step,
      t,
      tone: again ? "fail" : copy ? "block" : "on",
      skipped: step !== event.kind,
    });
  }
  return active;
}

/** Tone of each wire: the strongest tone of the steps on it. */
export function hopTones(active: readonly ActiveStep[]): Partial<Record<Hop, Tone>> {
  const rank: Record<Tone, number> = { idle: 0, on: 1, probe: 2, block: 3, fail: 4 };
  const tones: Partial<Record<Hop, Tone>> = {};
  for (const item of active) {
    const current = tones[item.step];
    if (!current || rank[item.tone] > rank[current]) tones[item.step] = item.tone;
  }
  return tones;
}

/** The crash, if the run has one: when it happened and when the consumer came back. */
export function crashOf(trace: Trace): { readonly at: number; readonly restartAt: number } | null {
  const crash = trace.events.find((event) => event.kind === "crash");
  const restart = trace.events.find((event) => event.kind === "restart");
  return crash && restart ? { at: crash.at, restartAt: restart.at } : null;
}

/** Share of the restart wait still left while the consumer is down, else null. */
export function restartLeft(trace: Trace, now: number): number | null {
  const crash = crashOf(trace);
  if (!crash || now < crash.at || now >= crash.restartAt) return null;
  return (crash.restartAt - now) / (crash.restartAt - crash.at);
}

/** Ids found in processed_messages just now (a skipped duplicate), for a short highlight. */
export function hitIds(trace: Trace, now: number): Set<string> {
  const hits = new Set<string>();
  for (const event of trace.events) {
    if (event.kind !== "skip-duplicate" || event.offset === undefined) continue;
    if (now >= event.at - STEP_MS && now < event.at + STEP_MS) {
      const id = MESSAGES[event.offset]?.id;
      if (id) hits.add(id);
    }
  }
  return hits;
}

/** The balance's tone: red once some message's effect was applied twice. */
export function balanceTone(state: StageState): Tone {
  if (state.applied.some((count) => count > 1)) return "fail";
  return state.balanceCents === 0 ? "idle" : "on";
}
