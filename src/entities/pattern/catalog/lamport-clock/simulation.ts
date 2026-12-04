/**
 * Events on three processes, stamped by physical clocks or by the snippet's Lamport clock
 * (lamportClock.ts). Each event happens at a fixed real time; a message joins its send to its
 * receive, and an external link (a phone call) joins two events outside the system.
 *
 * - messages: P1 sends m1 to P2, P2 sends m2 to P3; P3 has local events of its own. With
 *   `clock: "physical"` P2's clock runs 1.2 s behind, so m1 is received at a time before it
 *   was sent. With `clock: "lamport"` every receive gets a larger counter than its send.
 * - phone: P1 has two local events, then request A; its user phones a friend at P2, who makes
 *   request B. No message joins A and B.
 *
 * Thumbnail scenario (messages, Lamport clock):
 * - P2 is at counter 1 when m1 arrives stamped 2.
 * - P2 jumps to 3 for the receive, and P3 later jumps from 3 to 5 for m2.
 * - Every message line ends at a larger counter than it starts.
 */
import {
  compareTimestamps,
  LamportClock,
  type Timestamp,
} from "@/snippets/lamport-clock/lamportClock";

export const PROCESSES = ["P1", "P2", "P3"] as const;
export type ProcessName = (typeof PROCESSES)[number];

export type ScenarioName = "messages" | "phone";
/** none: event names only; physical: each process's wall clock in ms; lamport: counters. */
export type ClockKind = "none" | "physical" | "lamport";

export interface Params {
  readonly scenario: ScenarioName;
  readonly clock: ClockKind;
  /** Events drawn in the probe colour, e.g. a concurrent pair. */
  readonly highlight: readonly string[];
  /** Draw the total order (counter, then process) under the lanes. */
  readonly showOrder: boolean;
}

export const DEFAULT_PARAMS: Params = {
  scenario: "messages",
  clock: "lamport",
  highlight: [],
  showOrder: false,
};

/** Physical clock offsets from real time, in ms, and the reading at real time 0. */
export const SKEW_MS: Record<ProcessName, number> = { P1: 0, P2: -1_200, P3: 300 };
export const PHYSICAL_BASE_MS = 2_000;

interface EventScript {
  readonly id: string;
  readonly process: ProcessName;
  readonly at: number;
  /** The message this event sends or receives. */
  readonly send?: string;
  readonly receive?: string;
}

const SCRIPTS: Record<
  ScenarioName,
  {
    readonly endsAt: number;
    readonly events: readonly EventScript[];
    readonly phone?: readonly [string, string];
  }
> = {
  messages: {
    endsAt: 3_400,
    events: [
      { id: "a", process: "P1", at: 300 },
      { id: "x", process: "P2", at: 400 },
      { id: "e", process: "P3", at: 500 },
      { id: "b", process: "P1", at: 900, send: "m1" },
      { id: "f", process: "P3", at: 1_300 },
      { id: "c", process: "P2", at: 1_800, receive: "m1" },
      { id: "g", process: "P3", at: 2_100 },
      { id: "d", process: "P2", at: 2_400, send: "m2" },
      { id: "h", process: "P3", at: 3_100, receive: "m2" },
    ],
  },
  phone: {
    endsAt: 2_400,
    events: [
      { id: "a", process: "P1", at: 300 },
      { id: "b", process: "P1", at: 700 },
      { id: "A", process: "P1", at: 1_100 },
      { id: "B", process: "P2", at: 1_900 },
    ],
    phone: ["A", "B"],
  },
};

export interface StampedEvent {
  readonly id: string;
  readonly process: ProcessName;
  readonly at: number;
  readonly kind: "local" | "send" | "receive";
  /** Physical clock reading in ms, or Lamport counter; undefined with `clock: "none"`. */
  readonly stamp: number | undefined;
  /** The counter before this event, for a receive that jumped. */
  readonly before: number | undefined;
}

export interface Message {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly sentAt: number;
  readonly arrivesAt: number;
}

export interface Trace {
  readonly params: Params;
  readonly events: readonly StampedEvent[];
  readonly messages: readonly Message[];
  readonly phone: readonly [string, string] | undefined;
  readonly endsAt: number;
}

/** Stamps every event of the scenario with the chosen clock. */
export function run(params: Params): Trace {
  const script = SCRIPTS[params.scenario];
  const clocks = Object.fromEntries(
    PROCESSES.map((name) => [name, new LamportClock(name)]),
  ) as Record<ProcessName, LamportClock>;
  const sent = new Map<string, { event: string; at: number; stamp: Timestamp }>();
  const events: StampedEvent[] = [];
  const messages: Message[] = [];

  for (const event of script.events.toSorted((left, right) => left.at - right.at)) {
    const clock = clocks[event.process];
    const before = clock.now;
    let stamp: Timestamp;
    if (event.receive) {
      const message = sent.get(event.receive)!;
      stamp = clock.receive(message.stamp);
      messages.push({
        id: event.receive,
        from: message.event,
        to: event.id,
        sentAt: message.at,
        arrivesAt: event.at,
      });
    } else {
      stamp = clock.tick();
      if (event.send) sent.set(event.send, { event: event.id, at: event.at, stamp });
    }
    events.push({
      id: event.id,
      process: event.process,
      at: event.at,
      kind: event.send ? "send" : event.receive ? "receive" : "local",
      stamp:
        params.clock === "lamport"
          ? stamp.counter
          : params.clock === "physical"
            ? PHYSICAL_BASE_MS + event.at + SKEW_MS[event.process]
            : undefined,
      before: params.clock === "lamport" && event.receive ? before : undefined,
    });
  }
  return { params, events, messages, phone: script.phone, endsAt: script.endsAt };
}

export function eventById(trace: Trace, id: string): StampedEvent {
  const found = trace.events.find((event) => event.id === id);
  if (!found) throw new Error(`no event ${id}`);
  return found;
}

/** Whether `a` happened before `b`: same process and earlier, or a chain of messages. */
export function happenedBefore(trace: Trace, a: string, b: string): boolean {
  const next = (id: string): string[] => {
    const event = eventById(trace, id);
    const later = trace.events
      .filter((other) => other.process === event.process && other.at > event.at)
      .map((other) => other.id);
    const received = trace.messages
      .filter((message) => message.from === id)
      .map((message) => message.to);
    return [...later, ...received];
  };
  const seen = new Set<string>();
  const stack = next(a);
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (id === b) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...next(id));
  }
  return false;
}

/** Messages whose receive is stamped no later than their send: the Clock Condition fails. */
export function violations(trace: Trace): readonly Message[] {
  return trace.messages.filter((message) => {
    const from = eventById(trace, message.from).stamp;
    const to = eventById(trace, message.to).stamp;
    return from !== undefined && to !== undefined && to <= from;
  });
}

/** Events in the total order: Lamport counter, then process name. */
export function totalOrder(trace: Trace): readonly StampedEvent[] {
  return trace.events.toSorted((left, right) =>
    compareTimestamps(
      { counter: left.stamp ?? 0, process: left.process },
      { counter: right.stamp ?? 0, process: right.process },
    ),
  );
}

export interface State {
  /** Events that have happened by `now`. */
  readonly done: readonly StampedEvent[];
  /** Messages on the wire, with the share of the way travelled. */
  readonly inFlight: readonly (Message & { readonly t: number })[];
  readonly last: StampedEvent | undefined;
}

export function stateAt(trace: Trace, now: number): State {
  const done = trace.events.filter((event) => event.at <= now);
  return {
    done,
    inFlight: trace.messages
      .filter((message) => message.sentAt <= now && now < message.arrivesAt)
      .map((message) => ({
        ...message,
        t: (now - message.sentAt) / (message.arrivesAt - message.sentAt),
      })),
    last: done.at(-1),
  };
}

/** How long the end of a run stays on screen before the loop starts again. */
export const HOLD_MS = 2_400;

export const THUMBNAIL_PARAMS: Params = DEFAULT_PARAMS;

export const THUMBNAIL_SCENARIO = {
  endsAt: SCRIPTS.messages.endsAt,
  holdMs: 1_800,
  get periodMs() {
    return this.endsAt + this.holdMs;
  },
  /** Reduced motion: every event stamped. */
  get stillAtMs() {
    return this.endsAt;
  },
};
