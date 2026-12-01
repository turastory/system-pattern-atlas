import {
  NETWORK_MS,
  type Outcome,
  type Scenario,
  type Trace,
  type TraceEvent,
} from "@/entities/pattern/catalog/idempotency-key/simulation";
import type { Tone } from "@/shared/sim/palette";

/*
 * Drawing helpers shared by the detail simulation and the card thumbnail. The stage is a
 * sequence chart: client, server and key store are rows, time runs left to right, and every
 * request and response is a slanted line between two rows.
 */

export const OUTCOME_TONE: Record<Outcome, Tone> = {
  "charged-once": "on",
  "charged-twice": "fail",
  rejected: "block",
  "gave-up": "fail",
};

/** Idle stretches longer than this are drawn short, with a break on the axis. */
const GAP_MIN_MS = 1200;
/** How long a compressed idle stretch looks on the axis. */
const GAP_SHOWN_MS = 500;
/** Room after the last event. */
const TAIL_MS = 150;

export interface Gap {
  readonly from: number;
  readonly to: number;
}

/**
 * Time on the chart's x axis. Long idle stretches (a client that comes back seconds later)
 * are compressed so the busy parts keep their width.
 */
export interface TimeMap {
  readonly endMs: number;
  readonly gaps: readonly Gap[];
  /** Share of the axis (0 to 1) at `ms`. */
  readonly share: (ms: number) => number;
}

export function timeMapFor(trace: Trace): TimeMap {
  const times = [...new Set(trace.events.map((event) => event.at))].toSorted((a, b) => a - b);
  const gaps: Gap[] = [];
  for (let index = 1; index < times.length; index += 1) {
    const from = times[index - 1] ?? 0;
    const to = times[index] ?? 0;
    if (to - from > GAP_MIN_MS) gaps.push({ from: from + 200, to: to - 200 });
  }
  const endMs = trace.endsAt + TAIL_MS;
  const shown = (ms: number) => {
    let value = ms;
    for (const gap of gaps) {
      if (ms <= gap.from) break;
      const inside = Math.min(ms, gap.to) - gap.from;
      value -= inside - (inside / (gap.to - gap.from)) * GAP_SHOWN_MS;
    }
    return value;
  };
  const total = shown(endMs);
  return {
    endMs,
    gaps,
    share: (ms) => Math.min(1, Math.max(0, shown(ms) / total)),
  };
}

/** Axis ticks every 500 ms, outside the compressed stretches. */
export function ticksFor(map: TimeMap): number[] {
  const ticks: number[] = [];
  for (let ms = 0; ms <= map.endMs; ms += 500) {
    if (!map.gaps.some((gap) => ms > gap.from - 150 && ms < gap.to + 150)) ticks.push(ms);
  }
  return ticks;
}

/** The request body each attempt sends: "changed-payload" resends another amount. */
export function bodyOf(scenario: Scenario, attempt: number): string {
  return scenario === "changed-payload" && attempt > 1 ? "9900" : "4200";
}

/** A request (client to server) or a response (server to client). */
export interface Message {
  readonly id: string;
  readonly attempt: number;
  readonly direction: "request" | "response";
  readonly sentAt: number;
  readonly arrivesAt: number;
  readonly status?: number;
  /** Dropped by the network. */
  readonly lost: boolean;
  /** Reached a client that had stopped waiting for it. */
  readonly ignored: boolean;
  /** The stored response sent again. */
  readonly replayed: boolean;
  readonly tone: Tone;
}

export function messagesOf(trace: Trace): Message[] {
  const ignored = new Set(
    trace.events.filter((event) => event.kind === "ignored").map((event) => event.attempt),
  );
  const replayed = new Set(
    trace.events.filter((event) => event.kind === "replay").map((event) => event.attempt),
  );
  return trace.events.flatMap((event): Message[] => {
    if (event.kind === "send") {
      return [
        {
          id: `request-${event.attempt}`,
          attempt: event.attempt,
          direction: "request",
          sentAt: event.at,
          arrivesAt: event.at + NETWORK_MS,
          lost: false,
          ignored: false,
          replayed: false,
          tone: "on",
        },
      ];
    }
    if (event.kind !== "respond") return [];
    const flight = event.state.inFlight.find(
      (item) => item.attempt === event.attempt && item.direction === "response",
    );
    const lost = flight?.lost === true;
    const late = ignored.has(event.attempt);
    const status = event.status ?? 0;
    return [
      {
        id: `response-${event.attempt}`,
        attempt: event.attempt,
        direction: "response",
        sentAt: event.at,
        arrivesAt: event.at + NETWORK_MS,
        status,
        lost,
        ignored: late,
        replayed: replayed.has(event.attempt),
        tone: lost ? "fail" : status >= 400 ? "block" : late ? "idle" : "on",
      },
    ];
  });
}

/** Share of the way a message has travelled at `now` (0 before it leaves). */
export function travelled(message: Message, now: number): number {
  return Math.min(1, Math.max(0, (now - message.sentAt) / (message.arrivesAt - message.sentAt)));
}

/**
 * A charge on the card, and the processing before it (from the request's arrival). Every run
 * that starts ends in a charge, so clipping these spans to `now` also shows work in progress.
 */
export interface Charge {
  readonly attempt: number;
  readonly from: number;
  readonly at: number;
  /** 1 for the first charge, 2 for a second one. */
  readonly nth: number;
  readonly tone: Tone;
}

export function chargesOf(trace: Trace): Charge[] {
  const arrived = new Map<number, number>();
  const charges: Charge[] = [];
  for (const event of trace.events) {
    if (event.kind === "arrive") arrived.set(event.attempt, event.at);
    if (event.kind === "charge") {
      charges.push({
        attempt: event.attempt,
        from: arrived.get(event.attempt) ?? event.at,
        at: event.at,
        nth: event.state.charges,
        tone: event.state.charges > 1 ? "fail" : "on",
      });
    }
  }
  return charges;
}

/** What the server read or wrote in the key store. */
export type KeyOpKind = "claim" | "expired" | "store" | "replay" | "conflict" | "mismatch";

export interface KeyOp {
  readonly kind: KeyOpKind;
  readonly attempt: number;
  readonly at: number;
  /** Writes go down to the store, lookups come back up. */
  readonly write: boolean;
  readonly tone: Tone;
}

const KEY_OP_TONE: Record<KeyOpKind, Tone> = {
  claim: "on",
  store: "on",
  replay: "on",
  expired: "fail",
  conflict: "block",
  mismatch: "block",
};

export function keyOpsOf(trace: Trace): KeyOp[] {
  return trace.events.flatMap((event): KeyOp[] => {
    if (event.actor !== "db") return [];
    const kind = event.kind as KeyOpKind;
    return [
      {
        kind,
        attempt: event.attempt,
        at: event.at,
        write: kind === "claim" || kind === "expired" || kind === "store",
        tone: KEY_OP_TONE[kind],
      },
    ];
  });
}

/** One life of the key's row: locked from its claim, stored from the charge, gone at expiry. */
export interface KeyRowSpan {
  readonly from: number;
  /** When the response was stored; null while it is still locked. */
  readonly storedAt: number | null;
  readonly expiresAt: number;
}

export function keyRowSpans(trace: Trace, retentionMs: number): KeyRowSpan[] {
  const spans: KeyRowSpan[] = [];
  for (const event of trace.events) {
    if (event.kind === "claim" || event.kind === "expired") {
      spans.push({ from: event.at, storedAt: null, expiresAt: event.at + retentionMs });
    }
    const last = spans.at(-1);
    if (event.kind === "store" && last) {
      spans[spans.length - 1] = { ...last, storedAt: event.at };
    }
  }
  return spans;
}

/** How long the client waited on each attempt, and when it waited to send again. */
export interface ClientSpan {
  readonly from: number;
  readonly to: number;
  readonly kind: "wait" | "backoff";
}

export function clientSpans(trace: Trace): ClientSpan[] {
  const spans: ClientSpan[] = [];
  let waitFrom: number | null = null;
  let backoffFrom: number | null = null;
  for (const event of trace.events) {
    if (event.actor !== "client") continue;
    if (event.kind === "send") {
      if (backoffFrom !== null) spans.push({ from: backoffFrom, to: event.at, kind: "backoff" });
      backoffFrom = null;
      waitFrom = event.at;
    }
    const ends = event.kind === "timeout" || event.kind === "give-up" || event.kind === "receive";
    if (ends && waitFrom !== null) {
      spans.push({ from: waitFrom, to: event.at, kind: "wait" });
      waitFrom = null;
      if (event.state.client === "backoff") backoffFrom = event.at;
    }
  }
  return spans;
}

/** Client timeouts, where the client stopped waiting for an attempt. */
export function timeoutsOf(trace: Trace): TraceEvent[] {
  return trace.events.filter((event) => event.kind === "timeout" || event.kind === "give-up");
}

/**
 * A numbered step: requests, key-store decisions, charges and responses the client reads, in
 * event order.
 */
export type StepKind = "request" | "key" | "charge" | "response";

export interface Step {
  readonly n: number;
  readonly kind: StepKind;
  readonly at: number;
  readonly attempt: number;
  readonly tone: Tone;
  readonly message?: Message;
  readonly keyOp?: KeyOp;
  readonly charge?: Charge;
}

export function stepsOf(trace: Trace): Step[] {
  const messages = messagesOf(trace);
  const keyOps = keyOpsOf(trace).filter((op) => op.kind !== "store");
  const charges = chargesOf(trace);
  const steps: Omit<Step, "n">[] = [];
  for (const event of trace.events) {
    if (event.kind === "send" || event.kind === "respond") {
      const direction = event.kind === "send" ? "request" : "response";
      const message = messages.find(
        (item) => item.attempt === event.attempt && item.direction === direction,
      );
      // A response the client no longer waits for is drawn faded, without a number.
      if (message && !message.ignored) {
        steps.push({
          kind: direction,
          at: event.at,
          attempt: event.attempt,
          tone: message.tone,
          message,
        });
      }
    }
    if (event.actor === "db" && event.kind !== "store") {
      const keyOp = keyOps.find((op) => op.attempt === event.attempt && op.at === event.at);
      if (keyOp) {
        steps.push({ kind: "key", at: event.at, attempt: event.attempt, tone: keyOp.tone, keyOp });
      }
    }
    if (event.kind === "charge") {
      const charge = charges.find((item) => item.attempt === event.attempt);
      if (charge) {
        steps.push({
          kind: "charge",
          at: event.at,
          attempt: event.attempt,
          tone: charge.tone,
          charge,
        });
      }
    }
  }
  return steps.map((step, index) => ({ ...step, n: index + 1 }));
}
