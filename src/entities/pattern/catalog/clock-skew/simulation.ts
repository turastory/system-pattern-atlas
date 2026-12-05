/**
 * Fixed timelines of nodes whose wall clocks disagree, run through the snippet's lwwMerge, Lease
 * and commitWait (clockSkew.ts). Times are in units of true time; every clock counts the same
 * units. S is a store or lock service whose clock reads true time.
 *
 * - drift: B's clock runs 20% fast (much faster than any real quartz, so the drift shows), and
 *   NTP steps it back to true time at 150. B's event after the step gets a smaller stamp.
 * - lww: B's clock is 50 behind. A writes x=1, then B writes x=2; S keeps the larger stamp.
 * - leaseWall / leaseMonotonic: S grants A a 100-long lease at 100 and grants B a new one at 200.
 *   A's wall clock is stepped back 40 at 150. Judged on the wall clock, A keeps writing until
 *   240; judged on a monotonic clock with a margin of 10, A stops at 190.
 * - commitWait: B's clock is 50 behind; each clock's error bound is 55. Each write takes the
 *   latest bound as its timestamp and becomes visible once the earliest bound has passed it.
 *
 * Thumbnail scenario (lww):
 * - A writes x=1 stamped 100; S stores it.
 * - B writes x=2 30 later, stamped 80 by its slow clock.
 * - S keeps x=1: the later write is lost.
 */
import {
  commitTimestamp,
  hasPassed,
  Lease,
  lwwMerge,
  type Stamped,
} from "@/snippets/clock-skew/clockSkew";

export type NodeName = "A" | "B" | "S";
export type SceneName = "drift" | "lww" | "leaseWall" | "leaseMonotonic" | "commitWait";

export interface ClockSpec {
  readonly offset: number;
  /** Clock units per unit of true time. */
  readonly rate: number;
  /** Steps applied at true time `at`, e.g. by NTP. */
  readonly steps: readonly { readonly at: number; readonly by: number }[];
}

const TRUE_CLOCK: ClockSpec = { offset: 0, rate: 1, steps: [] };

/** What `node`'s wall clock reads at true time `t`. */
export function wallClock(spec: ClockSpec, t: number): number {
  const stepped = spec.steps.filter((step) => step.at <= t).reduce((sum, step) => sum + step.by, 0);
  return Math.round(spec.offset + t * spec.rate + stepped);
}

export type TimelineEvent =
  | { readonly kind: "tick"; readonly at: number; readonly node: NodeName; readonly stamp: number }
  | { readonly kind: "step"; readonly at: number; readonly node: NodeName; readonly by: number }
  | {
      readonly kind: "write";
      readonly at: number;
      readonly node: NodeName;
      readonly value: string;
      readonly stamp: number;
    }
  | {
      readonly kind: "apply";
      readonly at: number;
      readonly node: "S";
      readonly value: string;
      readonly kept: boolean;
    }
  | { readonly kind: "grant"; readonly at: number; readonly node: "S"; readonly to: NodeName }
  | {
      readonly kind: "leaseWrite";
      readonly at: number;
      readonly node: NodeName;
      /** Another node also holds the lease at this moment. */
      readonly conflict: boolean;
    }
  | { readonly kind: "leaseStop"; readonly at: number; readonly node: NodeName }
  | {
      readonly kind: "visible";
      readonly at: number;
      readonly node: NodeName;
      readonly value: string;
      readonly stamp: number;
    };

export interface Message {
  readonly from: NodeName;
  readonly to: NodeName;
  readonly sentAt: number;
  readonly arrivesAt: number;
}

export interface Bar {
  readonly node: NodeName;
  readonly from: number;
  readonly to: number;
  readonly kind: "lease" | "wait";
}

export type Outcome =
  | { readonly kind: "backwards"; readonly before: number; readonly after: number }
  | { readonly kind: "lost"; readonly kept: string; readonly lost: string }
  | { readonly kind: "twoLeaders"; readonly from: number; readonly to: number }
  | { readonly kind: "disjoint"; readonly stoppedAt: number; readonly nextFrom: number }
  | { readonly kind: "ordered"; readonly kept: string; readonly waits: readonly number[] };

export interface Trace {
  readonly scene: SceneName;
  readonly from: number;
  readonly to: number;
  readonly nodes: readonly NodeName[];
  readonly clocks: Readonly<Partial<Record<NodeName, ClockSpec>>>;
  readonly events: readonly TimelineEvent[];
  readonly messages: readonly Message[];
  readonly bars: readonly Bar[];
  /** True-time span in which two nodes act on the lease. */
  readonly overlap: { readonly from: number; readonly to: number } | null;
  readonly outcome: Outcome;
  /** Lease scenes: the clock A judges its lease on. */
  readonly leaseClock?: "wall" | "monotonic";
}

export const SKEW_B = -50;
export const LEASE = { grantedAt: 100, duration: 100, nextGrantAt: 200, stepAt: 150, stepBy: -40 };
export const LEASE_MARGIN = 10;
export const EPSILON = 55;

function drift(): Trace {
  const b: ClockSpec = { offset: 0, rate: 1.2, steps: [{ at: 150, by: -30 }] };
  const before = wallClock(b, 140);
  const after = wallClock(b, 160);
  return {
    scene: "drift",
    from: 80,
    to: 200,
    nodes: ["A", "B"],
    clocks: { A: TRUE_CLOCK, B: b },
    events: [
      { kind: "tick", at: 100, node: "A", stamp: wallClock(TRUE_CLOCK, 100) },
      { kind: "tick", at: 100, node: "B", stamp: wallClock(b, 100) },
      { kind: "tick", at: 140, node: "B", stamp: before },
      { kind: "step", at: 150, node: "B", by: -30 },
      { kind: "tick", at: 160, node: "B", stamp: after },
    ],
    messages: [],
    bars: [],
    overlap: null,
    outcome: { kind: "backwards", before, after },
  };
}

function lww(): Trace {
  const b: ClockSpec = { offset: SKEW_B, rate: 1, steps: [] };
  const writes = [
    { node: "A" as const, at: 100, value: "x=1", clock: TRUE_CLOCK },
    { node: "B" as const, at: 130, value: "x=2", clock: b },
  ];
  let stored: Stamped<string> | undefined;
  const events: TimelineEvent[] = [];
  const messages: Message[] = [];
  for (const write of writes) {
    const stamp = wallClock(write.clock, write.at);
    events.push({ kind: "write", at: write.at, node: write.node, value: write.value, stamp });
    messages.push({ from: write.node, to: "S", sentAt: write.at, arrivesAt: write.at + 10 });
    const incoming = { value: write.value, stampMs: stamp, writer: write.node };
    stored = lwwMerge(stored, incoming);
    events.push({
      kind: "apply",
      at: write.at + 10,
      node: "S",
      value: write.value,
      kept: stored === incoming,
    });
  }
  return {
    scene: "lww",
    from: 80,
    to: 160,
    nodes: ["A", "B", "S"],
    clocks: { A: TRUE_CLOCK, B: b },
    events,
    messages,
    bars: [],
    overlap: null,
    outcome: { kind: "lost", kept: stored!.value, lost: "x=2" },
  };
}

function lease(clock: "wall" | "monotonic"): Trace {
  const a: ClockSpec = { offset: 0, rate: 1, steps: [{ at: LEASE.stepAt, by: LEASE.stepBy }] };
  let now = 0;
  const holder =
    clock === "wall"
      ? new Lease(() => wallClock(a, now), LEASE.duration, 0)
      : new Lease(() => now, LEASE.duration, LEASE_MARGIN);
  now = LEASE.grantedAt;
  holder.requested();
  // A acts on the lease until its own clock says it is over.
  let stoppedAt = LEASE.grantedAt;
  while (holder.isHeld()) stoppedAt = ++now;
  const bFrom = LEASE.nextGrantAt;
  const overlap = stoppedAt > bFrom ? { from: bFrom, to: stoppedAt } : null;
  const aWrites = [120, 175, 220].map((at) => ({ at, held: at < stoppedAt }));
  const events = [
    { kind: "grant", at: LEASE.grantedAt, node: "S", to: "A" } as TimelineEvent,
    { kind: "step", at: LEASE.stepAt, node: "A", by: LEASE.stepBy } as TimelineEvent,
    { kind: "grant", at: bFrom, node: "S", to: "B" } as TimelineEvent,
    ...aWrites
      .filter((write) => write.held)
      .map((write): TimelineEvent => ({
        kind: "leaseWrite",
        at: write.at,
        node: "A",
        conflict: overlap !== null && write.at >= overlap.from,
      })),
    { kind: "leaseStop", at: stoppedAt, node: "A" } as TimelineEvent,
    ...[220, 245].map((at): TimelineEvent => ({
      kind: "leaseWrite",
      at,
      node: "B",
      conflict: overlap !== null && at < overlap.to,
    })),
  ].sort((x, y) => x.at - y.at);
  return {
    scene: clock === "wall" ? "leaseWall" : "leaseMonotonic",
    from: 80,
    to: 260,
    nodes: ["S", "A", "B"],
    clocks: { A: a },
    events,
    messages: [
      { from: "S", to: "A", sentAt: LEASE.grantedAt, arrivesAt: LEASE.grantedAt + 6 },
      { from: "S", to: "B", sentAt: bFrom, arrivesAt: bFrom + 6 },
    ],
    bars: [
      { node: "A", from: LEASE.grantedAt, to: stoppedAt, kind: "lease" },
      { node: "B", from: bFrom, to: 260, kind: "lease" },
    ],
    overlap,
    outcome: overlap
      ? { kind: "twoLeaders", from: overlap.from, to: overlap.to }
      : { kind: "disjoint", stoppedAt, nextFrom: bFrom },
    leaseClock: clock,
  };
}

function commitWaitScene(): Trace {
  const b: ClockSpec = { offset: SKEW_B, rate: 1, steps: [] };
  const plan = [
    { node: "A" as const, at: 100, value: "x=1", clock: TRUE_CLOCK },
    { node: "B" as const, at: 220, value: "x=2", clock: b },
  ];
  const events: TimelineEvent[] = [];
  const bars: Bar[] = [];
  let stored: Stamped<string> | undefined;
  const waits: number[] = [];
  for (const write of plan) {
    const reading = (t: number) => {
      const clock = wallClock(write.clock, t);
      return { earliest: clock - EPSILON, latest: clock + EPSILON };
    };
    const stamp = commitTimestamp(reading(write.at));
    let t = write.at;
    while (!hasPassed(reading(t), stamp)) t += 1;
    events.push({ kind: "write", at: write.at, node: write.node, value: write.value, stamp });
    bars.push({ node: write.node, from: write.at, to: t, kind: "wait" });
    events.push({ kind: "visible", at: t, node: write.node, value: write.value, stamp });
    waits.push(t - write.at);
    stored = lwwMerge(stored, { value: write.value, stampMs: stamp, writer: write.node });
  }
  return {
    scene: "commitWait",
    from: 90,
    to: 340,
    nodes: ["A", "B"],
    clocks: { A: TRUE_CLOCK, B: b },
    events: events.sort((x, y) => x.at - y.at),
    messages: [],
    bars,
    overlap: null,
    outcome: { kind: "ordered", kept: stored!.value, waits },
  };
}

export function run(scene: SceneName): Trace {
  switch (scene) {
    case "drift":
      return drift();
    case "lww":
      return lww();
    case "leaseWall":
      return lease("wall");
    case "leaseMonotonic":
      return lease("monotonic");
    case "commitWait":
      return commitWaitScene();
  }
}

/** Events that have happened by true time `now`. */
export function eventsAt(trace: Trace, now: number): readonly TimelineEvent[] {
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

/** Loop ms per unit of true time in the scenes and the thumbnail. */
export const PLAY_SCALE = 30;
/** How long the end of a run stays on screen before the loop starts again. */
export const HOLD_MS = 2_400;

/** Loop length of a scene's run before the hold. */
export function playMs(trace: Trace): number {
  return (trace.to - trace.from) * PLAY_SCALE;
}

export const THUMBNAIL_SCENARIO = {
  scene: "lww" as SceneName,
  holdMs: 2_000,
  get periodMs() {
    return playMs(run("lww")) + this.holdMs;
  },
  /** Reduced motion: the end, with x=2 dropped. */
  get stillAtMs() {
    return playMs(run("lww"));
  },
};
