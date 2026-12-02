import {
  ORDERS,
  type ConsumerId,
  type StageState,
  type Trace,
} from "@/entities/pattern/catalog/duplicate-processing/simulation";
import type { Tone } from "@/shared/sim/palette";

/*
 * Drawing helpers the detail stage and the card thumbnail share. They read the trace; nothing
 * here changes the model.
 */

/** How long a poll or a commit takes to cross its wire on the stage. */
export const HOP_MS = 400;

/** One payment call: it runs from `start` to `end`, when the provider answered. */
export interface Charge {
  readonly id: number;
  readonly consumer: ConsumerId;
  readonly order: string;
  readonly orderIndex: number;
  readonly start: number;
  readonly end: number;
  /** Ink for the first charge of an order, red for money moved again, amber for a replay. */
  readonly tone: Tone;
}

export function chargesOf(trace: Trace): Charge[] {
  const charges: Charge[] = [];
  for (const [id, event] of trace.events.entries()) {
    if (event.kind !== "charged" && event.kind !== "replayed") continue;
    const order = event.order ?? "";
    const orderIndex = ORDERS.indexOf(order);
    const again = (event.state.timesCharged[orderIndex] ?? 0) > 1;
    charges.push({
      id,
      consumer: event.consumer,
      order,
      orderIndex,
      start: event.at - trace.params.chargeMs,
      end: event.at,
      tone: event.kind === "replayed" ? "block" : again ? "fail" : "on",
    });
  }
  return charges;
}

export type Hop = "poll" | "charge";

/** Something moving on a wire now: a poll or a commit between Kafka and a consumer, a call. */
export interface Flight {
  readonly id: string;
  readonly consumer: ConsumerId;
  readonly hop: Hop;
  /** 0 to 1 along the wire; commits travel it backwards. */
  readonly t: number;
  readonly tone: Tone;
  readonly reverse: boolean;
  readonly failed: boolean;
}

export function flightsAt(trace: Trace, charges: readonly Charge[], now: number): Flight[] {
  const flights: Flight[] = [];
  for (const [index, event] of trace.events.entries()) {
    if (event.at > now) break;
    if (now >= event.at + HOP_MS) continue;
    const t = (now - event.at) / HOP_MS;
    if (event.kind === "poll") {
      flights.push({
        id: `p${index}`,
        consumer: event.consumer,
        hop: "poll",
        t,
        tone: "on",
        reverse: false,
        failed: false,
      });
    }
    if (event.kind === "commit" || event.kind === "commit-failed") {
      const failed = event.kind === "commit-failed";
      flights.push({
        id: `c${index}`,
        consumer: event.consumer,
        hop: "poll",
        t,
        tone: failed ? "fail" : "on",
        reverse: true,
        failed,
      });
    }
  }
  for (const charge of charges) {
    if (now < charge.start || now >= charge.end) continue;
    flights.push({
      id: `x${charge.id}`,
      consumer: charge.consumer,
      hop: "charge",
      t: (now - charge.start) / (charge.end - charge.start),
      tone: charge.tone,
      reverse: false,
      failed: false,
    });
  }
  return flights;
}

const RANK: Record<Tone, number> = { idle: 0, on: 1, probe: 2, block: 3, fail: 4 };

/** Tone of a wire: the strongest tone on it now. */
export function wireTone(flights: readonly Flight[], consumer: ConsumerId, hop: Hop): Tone {
  let tone: Tone = "idle";
  for (const flight of flights) {
    if (flight.consumer !== consumer || flight.hop !== hop) continue;
    if (RANK[flight.tone] > RANK[tone]) tone = flight.tone;
  }
  return tone;
}

/** The order charged most so far (the first one on a tie) and how often. */
export function mostCharged(state: StageState): { readonly order: string; readonly times: number } {
  let best = 0;
  for (const [index, times] of state.timesCharged.entries()) {
    if (times > (state.timesCharged[best] ?? 0)) best = index;
  }
  return { order: ORDERS[best] ?? "", times: state.timesCharged[best] ?? 0 };
}

/** Partition cell tone: grey before its first charge, ink once, red once money moved again. */
export function orderTone(times: number): Tone {
  return times > 1 ? "fail" : times === 1 ? "on" : "idle";
}

/** Share of the crashed member's session timeout still left, while nobody owns the partition. */
export function takeoverLeft(trace: Trace, now: number): number | null {
  const crash = trace.events.find((event) => event.kind === "crash");
  if (!crash || now < crash.at) return null;
  const takeover = trace.events.find((event) => event.kind === "assigned" && event.at > crash.at);
  if (!takeover || now >= takeover.at) return null;
  return (takeover.at - now) / (takeover.at - crash.at);
}
