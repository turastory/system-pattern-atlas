/**
 * Three nodes A, B and C stamp their events with one of three clocks, run through the snippet's
 * HybridLogicalClock (hlc.ts) for the HLC mode. Each node's physical clock reads true time plus
 * a fixed offset. Times are in ms of true time; the physical clocks count ms too.
 *
 * - message: B's clock is 40 ms behind. A sends m1 to B, B later sends m2 to C. C also has a
 *   local event between A's send and B's receive.
 * - fastClock: C's clock is 300 ms ahead. C sends m3 to A. With `maxOffset` set, A refuses the
 *   message because its stamp is further ahead of A's clock than that.
 *
 * Modes: physical (the node's own clock reading), lamport (a counter that jumps past received
 * stamps), hlc (l, c).
 *
 * Thumbnail scenario (message, hlc, A and B only):
 * - A sends m1 stamped 120,0; B's clock reads only 110 when it arrives.
 * - B stamps the receive 120,1: after the send, although its clock is behind.
 * - B's next local event at clock 135 starts over at 135,0.
 */
import {
  ClockOffsetError,
  compareHlc,
  HybridLogicalClock,
  type HlcTimestamp,
} from "@/snippets/hybrid-logical-clock/hlc";

export const NODES = ["A", "B", "C"] as const;
export type NodeName = (typeof NODES)[number];

export type Mode = "physical" | "lamport" | "hlc";
export type ScenarioName = "message" | "fastClock";

export interface Params {
  readonly scenario: ScenarioName;
  readonly mode: Mode;
  /** HLC only: refuse a message stamped more than this ahead of the receiver's clock; null: no check. */
  readonly maxOffset: number | null;
}

export const DEFAULT_PARAMS: Params = { scenario: "message", mode: "hlc", maxOffset: null };

interface LocalStep {
  readonly at: number;
  readonly kind: "local";
  readonly node: NodeName;
  readonly id: string;
}

interface SendStep {
  readonly at: number;
  readonly kind: "send";
  readonly node: NodeName;
  readonly id: string;
  readonly to: NodeName;
  readonly arrivesAt: number;
}

type Step = LocalStep | SendStep;

interface Script {
  readonly offsets: Readonly<Record<NodeName, number>>;
  readonly steps: readonly Step[];
  readonly startsAt: number;
  readonly endsAt: number;
}

export const SCRIPTS: Record<ScenarioName, Script> = {
  message: {
    offsets: { A: 0, B: -40, C: 0 },
    startsAt: 90,
    endsAt: 240,
    steps: [
      { at: 100, kind: "local", node: "A", id: "a1" },
      { at: 120, kind: "send", node: "A", id: "m1", to: "B", arrivesAt: 150 },
      { at: 130, kind: "local", node: "C", id: "c1" },
      { at: 175, kind: "local", node: "B", id: "b2" },
      { at: 200, kind: "send", node: "B", id: "m2", to: "C", arrivesAt: 225 },
    ],
  },
  fastClock: {
    offsets: { A: 0, B: 0, C: 300 },
    startsAt: 90,
    endsAt: 240,
    steps: [
      { at: 100, kind: "local", node: "A", id: "a1" },
      { at: 120, kind: "send", node: "C", id: "m3", to: "A", arrivesAt: 150 },
      { at: 170, kind: "local", node: "B", id: "b1" },
      { at: 200, kind: "local", node: "A", id: "a2" },
    ],
  },
};

export interface Stamped {
  /** The step's id; a receive has the message id with "@" and the receiver, e.g. "m1@B". */
  readonly id: string;
  readonly node: NodeName;
  readonly kind: "local" | "send" | "receive";
  /** True time of the event. */
  readonly at: number;
  /** The node's physical clock reading at the event. */
  readonly pt: number;
  /** The stamp: physical uses l = pt, lamport l = counter, both with c = 0. Null when refused. */
  readonly stamp: HlcTimestamp | null;
  /** A receive whose stamp is not after its send's. */
  readonly violation: boolean;
  /** A receive refused for exceeding maxOffset. */
  readonly refused: boolean;
}

export interface Message {
  readonly id: string;
  readonly from: NodeName;
  readonly to: NodeName;
  readonly sentAt: number;
  readonly arrivesAt: number;
}

export interface Trace {
  readonly params: Params;
  readonly offsets: Readonly<Record<NodeName, number>>;
  readonly events: readonly Stamped[];
  readonly messages: readonly Message[];
  readonly startsAt: number;
  readonly endsAt: number;
}

/** Stamps every event of the scenario with the chosen clock. */
export function run(params: Params): Trace {
  const script = SCRIPTS[params.scenario];
  let now = 0;
  const pt = (node: NodeName) => now + script.offsets[node];
  const hlc = Object.fromEntries(
    NODES.map((node) => [
      node,
      new HybridLogicalClock(() => pt(node), params.maxOffset ?? Number.POSITIVE_INFINITY),
    ]),
  ) as Record<NodeName, HybridLogicalClock>;
  const lamport: Record<NodeName, number> = { A: 0, B: 0, C: 0 };

  const messages: Message[] = script.steps.flatMap((step) =>
    step.kind === "send"
      ? [{ id: step.id, from: step.node, to: step.to, sentAt: step.at, arrivesAt: step.arrivesAt }]
      : [],
  );
  const timeline = [
    ...script.steps.map((step) => ({ at: step.at, step })),
    ...messages.map((message) => ({ at: message.arrivesAt, message })),
  ].sort((a, b) => a.at - b.at);

  const sent = new Map<string, HlcTimestamp>();
  const events: Stamped[] = [];
  for (const item of timeline) {
    now = item.at;
    if ("step" in item) {
      const { step } = item;
      const stamp = tick(params.mode, step.node);
      if (step.kind === "send") sent.set(step.id, stamp);
      events.push({
        id: step.id,
        node: step.node,
        kind: step.kind,
        at: step.at,
        pt: pt(step.node),
        stamp,
        violation: false,
        refused: false,
      });
      continue;
    }
    const { message } = item;
    const remote = sent.get(message.id)!;
    let stamp: HlcTimestamp | null;
    try {
      stamp = receive(params.mode, message.to, remote);
    } catch (error) {
      if (!(error instanceof ClockOffsetError)) throw error;
      stamp = null;
    }
    events.push({
      id: `${message.id}@${message.to}`,
      node: message.to,
      kind: "receive",
      at: message.arrivesAt,
      pt: pt(message.to),
      stamp,
      violation: stamp !== null && compareHlc(stamp, remote) <= 0,
      refused: stamp === null,
    });
  }
  return {
    params,
    offsets: script.offsets,
    events,
    messages,
    startsAt: script.startsAt,
    endsAt: script.endsAt,
  };

  function tick(mode: Mode, node: NodeName): HlcTimestamp {
    if (mode === "physical") return { l: pt(node), c: 0 };
    if (mode === "lamport") return { l: (lamport[node] += 1), c: 0 };
    return hlc[node].now();
  }

  function receive(mode: Mode, node: NodeName, remote: HlcTimestamp): HlcTimestamp {
    if (mode === "physical") return { l: pt(node), c: 0 };
    if (mode === "lamport") {
      lamport[node] = Math.max(lamport[node], remote.l) + 1;
      return { l: lamport[node], c: 0 };
    }
    return hlc[node].receive(remote);
  }
}

/** Events that have happened by `now`. */
export function eventsAt(trace: Trace, now: number): readonly Stamped[] {
  return trace.events.filter((event) => event.at <= now);
}

/** Messages on the wire at `now`, with the share of the way each has travelled. */
export function inFlight(trace: Trace, now: number): (Message & { readonly t: number })[] {
  return trace.messages
    .filter((message) => message.sentAt <= now && now < message.arrivesAt)
    .map((message) => ({
      ...message,
      t: (now - message.sentAt) / (message.arrivesAt - message.sentAt),
    }));
}

/** How far each event's HLC l is ahead of its node's clock; the largest over the run. */
export function maxAhead(trace: Trace): number {
  return Math.max(0, ...trace.events.map((event) => (event.stamp ? event.stamp.l - event.pt : 0)));
}

/** How long the end of a run stays on screen before the loop starts again, in ms of loop time. */
export const HOLD_MS = 2_400;
/** Loop ms per ms of true time in the scenes. */
export const PLAY_SCALE = 30;

export const THUMBNAIL_PARAMS: Params = DEFAULT_PARAMS;

export const THUMBNAIL_SCENARIO = {
  /** True time 90 to 190 at PLAY_SCALE, then hold. */
  from: 90,
  until: 190,
  holdMs: 2_000,
  get periodMs() {
    return (this.until - this.from) * PLAY_SCALE + this.holdMs;
  },
  /** Reduced motion: after B's receive and its next local event. */
  get stillAtMs() {
    return (this.until - this.from) * PLAY_SCALE;
  },
};
