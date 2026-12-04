/**
 * Causal consistency on three replicas, run through the snippet's Replica and Session
 * (causalStore.ts). Each client works at its own replica: Alice at r1, Bob at r2, Carol at r3.
 * A write is applied at once where it is made and reaches each other replica after a fixed delay.
 *
 * - forum: Alice posts a question at r1. Bob reads it at r2 and posts a reply, so the reply
 *   depends on the question. Carol reads both keys at r3 twice. With `slowPost` the question
 *   reaches r3 after the reply.
 * - concurrent: Alice at r1 and Bob at r2 set the same title without seeing each other's write.
 *   All three read the title at the end.
 *
 * Thumbnail scenario (forum, slow question, dependencies checked):
 * - The reply reaches r3 before the question and waits there, dashed and amber.
 * - The question arrives, and r3 applies both.
 * - Carol's last read shows both; at no point does she see the reply alone.
 */
import {
  Replica,
  Session,
  type ConflictRule,
  type Write,
} from "@/snippets/causal-consistency/causalStore";

export const REPLICAS = ["r1", "r2", "r3"] as const;
export type ReplicaName = (typeof REPLICAS)[number];
export const CLIENTS = ["Alice", "Bob", "Carol"] as const;
export type ClientName = (typeof CLIENTS)[number];
export const HOME: Record<ClientName, ReplicaName> = { Alice: "r1", Bob: "r2", Carol: "r3" };

export type ScenarioName = "forum" | "concurrent";

export interface Params {
  readonly scenario: ScenarioName;
  /** Hold a remote write back until its dependencies are applied (causal); off: apply on arrival. */
  readonly checkDependencies: boolean;
  readonly conflict: ConflictRule;
  /** forum only: the question reaches r3 after the reply. */
  readonly slowPost: boolean;
}

export const DEFAULT_PARAMS: Params = {
  scenario: "forum",
  checkDependencies: true,
  conflict: "last-writer-wins",
  slowPost: true,
};

/** Keys each scenario uses, in display order. */
export const KEYS: Record<ScenarioName, readonly string[]> = {
  forum: ["post", "reply"],
  concurrent: ["title"],
};

interface WriteStep {
  readonly at: number;
  readonly kind: "write";
  readonly client: ClientName;
  readonly id: string;
  readonly key: string;
  readonly value: string;
  /** Delay to each other replica, in ms. */
  readonly delays: Partial<Record<ReplicaName, number>>;
}

interface ReadStep {
  readonly at: number;
  readonly kind: "read";
  readonly client: ClientName;
  readonly keys: readonly string[];
}

type Step = WriteStep | ReadStep;

function script(params: Params): { readonly steps: readonly Step[]; readonly endsAt: number } {
  if (params.scenario === "forum")
    return {
      endsAt: 4_000,
      steps: [
        {
          at: 300,
          kind: "write",
          client: "Alice",
          id: "q",
          key: "post",
          value: "q",
          delays: { r2: 600, r3: params.slowPost ? 2_700 : 800 },
        },
        { at: 1_200, kind: "read", client: "Bob", keys: ["post"] },
        {
          at: 1_500,
          kind: "write",
          client: "Bob",
          id: "r",
          key: "reply",
          value: "r",
          delays: { r1: 600, r3: 500 },
        },
        { at: 2_400, kind: "read", client: "Carol", keys: ["post", "reply"] },
        { at: 3_500, kind: "read", client: "Carol", keys: ["post", "reply"] },
      ],
    };
  return {
    endsAt: 3_200,
    steps: [
      {
        at: 300,
        kind: "write",
        client: "Alice",
        id: "a",
        key: "title",
        value: "a",
        delays: { r2: 1_400, r3: 600 },
      },
      {
        at: 500,
        kind: "write",
        client: "Bob",
        id: "b",
        key: "title",
        value: "b",
        delays: { r1: 700, r3: 1_000 },
      },
      { at: 2_600, kind: "read", client: "Alice", keys: ["title"] },
      { at: 2_600, kind: "read", client: "Bob", keys: ["title"] },
      { at: 2_600, kind: "read", client: "Carol", keys: ["title"] },
    ],
  };
}

export interface Message {
  readonly id: string;
  readonly from: ReplicaName;
  readonly to: ReplicaName;
  readonly sentAt: number;
  readonly arrivesAt: number;
}

export interface ReadResult {
  readonly client: ClientName;
  readonly at: number;
  /** Write id (or value) seen per key; undefined when the key has no value there. */
  readonly values: Readonly<Record<string, string | undefined>>;
  /** It saw a write without a write that write depends on. */
  readonly violation: boolean;
}

export interface ReplicaView {
  readonly values: Readonly<Record<string, string | undefined>>;
  /** Writes received but held back for a missing dependency. */
  readonly held: readonly string[];
}

export interface State {
  readonly replicas: Readonly<Record<ReplicaName, ReplicaView>>;
  readonly reads: readonly ReadResult[];
  /** The latest step or arrival, for the caption. */
  readonly last:
    | { readonly kind: "write"; readonly client: ClientName; readonly id: string }
    | { readonly kind: "read"; readonly client: ClientName }
    | {
        readonly kind: "arrive";
        readonly id: string;
        readonly to: ReplicaName;
        readonly held: boolean;
      }
    | null;
}

export interface Trace {
  readonly params: Params;
  readonly messages: readonly Message[];
  readonly endsAt: number;
}

/** The messages a run sends: one per write and other replica. */
export function run(params: Params): Trace {
  const { steps, endsAt } = script(params);
  const messages = steps.flatMap((step) =>
    step.kind === "write"
      ? Object.entries(step.delays).map(([to, delay]) => ({
          id: step.id,
          from: HOME[step.client],
          to: to as ReplicaName,
          sentAt: step.at,
          arrivesAt: step.at + delay,
        }))
      : [],
  );
  return { params, messages, endsAt };
}

/** Replays the run up to `now` (ms) through fresh replicas and sessions. */
export function stateAt(trace: Trace, now: number): State {
  const { steps } = script(trace.params);
  const options = {
    checkDependencies: trace.params.checkDependencies,
    conflict: trace.params.conflict,
  };
  const replicas = Object.fromEntries(
    REPLICAS.map((name) => [name, new Replica(name, options)]),
  ) as Record<ReplicaName, Replica>;
  const sessions = Object.fromEntries(CLIENTS.map((name) => [name, new Session()])) as Record<
    ClientName,
    Session
  >;
  const written = new Map<string, Write>();
  const reads: ReadResult[] = [];
  let last: State["last"] = null;

  // Steps come before arrivals at the same time; arrivals keep their send order.
  const events = [
    ...steps.map((step, order) => ({ at: step.at, rank: 0, order, step })),
    ...trace.messages.map((message, order) => ({ at: message.arrivesAt, rank: 1, order, message })),
  ]
    .filter((event) => event.at <= now)
    .sort((a, b) => a.at - b.at || a.rank - b.rank || a.order - b.order);

  for (const event of events) {
    if ("message" in event) {
      const { message } = event;
      const write = written.get(message.id)!;
      const applied = replicas[message.to].receive(write);
      last = { kind: "arrive", id: message.id, to: message.to, held: applied.length === 0 };
      continue;
    }
    const { step } = event;
    const replica = replicas[HOME[step.client]];
    const session = sessions[step.client];
    if (step.kind === "write") {
      written.set(step.id, replica.write(session, step.id, step.key, step.value));
      last = { kind: "write", client: step.client, id: step.id };
    } else {
      const seen = step.keys.map((key) => replica.read(session, key));
      reads.push({
        client: step.client,
        at: step.at,
        values: Object.fromEntries(step.keys.map((key, index) => [key, seen[index]?.value])),
        // Every dependency of what was read must be applied at the same replica.
        violation: seen.some((write) => write?.deps.some((dep) => !replica.has(dep))),
      });
      last = { kind: "read", client: step.client };
    }
  }

  const keys = KEYS[trace.params.scenario];
  const view = (replica: Replica): ReplicaView => ({
    values: Object.fromEntries(keys.map((key) => [key, replica.read(new Session(), key)?.value])),
    held: replica.waiting.map((write) => write.id),
  });
  return {
    replicas: {
      r1: view(replicas.r1),
      r2: view(replicas.r2),
      r3: view(replicas.r3),
    },
    reads,
    last,
  };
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

/** Whether the replicas hold different values for some key at `now`. */
export function diverged(state: State): boolean {
  return Object.keys(state.replicas.r1.values).some(
    (key) => new Set(REPLICAS.map((name) => state.replicas[name].values[key])).size > 1,
  );
}

/** How long the end of a run stays on screen before the loop starts again. */
export const HOLD_MS = 2_200;

export const THUMBNAIL_PARAMS: Params = DEFAULT_PARAMS;

export const THUMBNAIL_SCENARIO = {
  /** The run is 4 s long; the thumbnail plays it at that speed, then holds the end. */
  endsAt: 4_000,
  holdMs: 2_000,
  get periodMs() {
    return this.endsAt + this.holdMs;
  },
  /** Reduced motion: the end, with both writes applied everywhere. */
  get stillAtMs() {
    return this.endsAt;
  },
};
