/**
 * Three replicas that accept writes without coordinating and send their whole state to the
 * others after each write; a replica merges every state it receives. The merge is the snippet's
 * (crdt.ts), chosen by `type`. Alice works at r1, Bob at r2, Carol reads at r3.
 *
 * - cart (lww-register, mv-register, or-set): every replica starts with the cart {milk}.
 *   Bob adds eggs at r2 at 0.3 s; Alice, not having seen it, removes milk at r1 at 0.5 s.
 *   r3 receives Bob's state first, then Alice's. Carol reads the cart at r3 at 2.4 s.
 * - likes (g-counter): Alice likes twice at r1, Bob adds 3 at r2. r3 receives Alice's newer
 *   state before her older one, and Bob's state twice.
 *
 * Thumbnail scenario (or-set):
 * - r1, r2 and r3 hold {milk}. Bob's add of eggs and Alice's remove of milk travel to the others.
 * - r3 merges Bob's state, then Alice's; r1 and r2 receive the other one late.
 * - Every replica ends with {eggs}: the add and the remove both stay.
 */
import {
  gIncrement,
  gMerge,
  gValue,
  lwwMerge,
  lwwWrite,
  mvMerge,
  mvWrite,
  orAdd,
  orElements,
  orMerge,
  orRemove,
  type GCounter,
  type LwwRegister,
  type MvRegister,
  type ORSet,
} from "@/snippets/crdt/crdt";

export const REPLICAS = ["r1", "r2", "r3"] as const;
export type ReplicaName = (typeof REPLICAS)[number];
export const CLIENTS = ["Alice", "Bob", "Carol"] as const;
export type ClientName = (typeof CLIENTS)[number];
export const HOME: Record<ClientName, ReplicaName> = { Alice: "r1", Bob: "r2", Carol: "r3" };

export type TypeName = "lww-register" | "mv-register" | "or-set" | "g-counter";

export interface Params {
  readonly type: TypeName;
}

export const DEFAULT_PARAMS: Params = { type: "or-set" };

type Cart = readonly string[];

/** One replica's state, by type. */
export type ReplicaState =
  | { readonly type: "lww-register"; readonly state: LwwRegister<Cart> }
  | { readonly type: "mv-register"; readonly state: MvRegister<Cart> }
  | { readonly type: "or-set"; readonly state: ORSet<string> }
  | { readonly type: "g-counter"; readonly state: GCounter };

type Op =
  | { readonly kind: "add"; readonly element: string; readonly tag: string }
  | { readonly kind: "remove"; readonly element: string }
  | { readonly kind: "like"; readonly by: number };

interface WriteStep {
  readonly at: number;
  readonly kind: "write";
  readonly client: ClientName;
  readonly id: string;
  readonly op: Op;
  /** Delays to each other replica, in ms; a list sends the state that many times. */
  readonly delays: Partial<Record<ReplicaName, readonly number[]>>;
}

interface ReadStep {
  readonly at: number;
  readonly kind: "read";
  readonly client: ClientName;
}

type Step = WriteStep | ReadStep;

const CART_STEPS: readonly Step[] = [
  {
    at: 300,
    kind: "write",
    client: "Bob",
    id: "b1",
    op: { kind: "add", element: "eggs", tag: "b1" },
    delays: { r1: [700], r3: [500] },
  },
  {
    at: 500,
    kind: "write",
    client: "Alice",
    id: "a1",
    op: { kind: "remove", element: "milk" },
    delays: { r2: [1_400], r3: [900] },
  },
  { at: 2_400, kind: "read", client: "Carol" },
];

const LIKES_STEPS: readonly Step[] = [
  {
    at: 300,
    kind: "write",
    client: "Alice",
    id: "a1",
    op: { kind: "like", by: 1 },
    delays: { r2: [500], r3: [1_500] },
  },
  {
    at: 500,
    kind: "write",
    client: "Bob",
    id: "b1",
    op: { kind: "like", by: 3 },
    delays: { r1: [600], r3: [400, 1_300] },
  },
  {
    at: 900,
    kind: "write",
    client: "Alice",
    id: "a2",
    op: { kind: "like", by: 1 },
    delays: { r2: [600], r3: [500] },
  },
  { at: 2_400, kind: "read", client: "Carol" },
];

export const ENDS_AT = 2_800;

function steps(params: Params): readonly Step[] {
  return params.type === "g-counter" ? LIKES_STEPS : CART_STEPS;
}

/** Every replica's state before the run: the cart {milk}, written by Alice earlier, or 0 likes. */
function initial(type: TypeName): ReplicaState {
  switch (type) {
    case "lww-register":
      return { type, state: lwwWrite(["milk"], 0, "r1") };
    case "mv-register":
      return { type, state: mvWrite<Cart>([], ["milk"], "r1") };
    case "or-set":
      return { type, state: orAdd({ adds: [], removed: [] }, "milk", "a0") };
    case "g-counter":
      return { type, state: {} };
  }
}

function cartOf(state: ReplicaState): Cart {
  if (state.type === "lww-register") return state.state.value;
  if (state.type === "or-set") return orElements(state.state);
  return [];
}

function apply(replica: ReplicaState, op: Op, at: number, name: ReplicaName): ReplicaState {
  if (replica.type === "g-counter") {
    if (op.kind !== "like") throw new Error("a counter only takes likes");
    return { type: replica.type, state: gIncrement(replica.state, name, op.by) };
  }
  if (op.kind === "like") throw new Error("a cart takes adds and removes");
  if (replica.type === "or-set")
    return {
      type: replica.type,
      state:
        op.kind === "add"
          ? orAdd(replica.state, op.element, op.tag)
          : orRemove(replica.state, op.element),
    };
  // The registers hold the whole cart: the client writes the cart it sees, changed.
  const seen =
    replica.type === "mv-register"
      ? [...new Set(replica.state.flatMap((version) => version.value))]
      : cartOf(replica);
  const next = op.kind === "add" ? [...seen, op.element] : seen.filter((e) => e !== op.element);
  return replica.type === "lww-register"
    ? { type: replica.type, state: lwwWrite(next, at, name) }
    : { type: replica.type, state: mvWrite(replica.state, next, name) };
}

function merge(a: ReplicaState, b: ReplicaState): ReplicaState {
  if (a.type === "lww-register" && b.type === a.type)
    return { type: a.type, state: lwwMerge(a.state, b.state) };
  if (a.type === "mv-register" && b.type === a.type)
    return { type: a.type, state: mvMerge(a.state, b.state) };
  if (a.type === "or-set" && b.type === a.type)
    return { type: a.type, state: orMerge(a.state, b.state) };
  if (a.type === "g-counter" && b.type === a.type)
    return { type: a.type, state: gMerge(a.state, b.state) };
  throw new Error("states of different types");
}

export interface Message {
  readonly id: string;
  /** 0 for the first send of a state, 1 for a repeat. */
  readonly copy: number;
  readonly from: ReplicaName;
  readonly to: ReplicaName;
  readonly sentAt: number;
  readonly arrivesAt: number;
}

export interface Trace {
  readonly params: Params;
  readonly messages: readonly Message[];
  readonly endsAt: number;
}

export function run(params: Params): Trace {
  const messages = steps(params).flatMap((step) =>
    step.kind === "write"
      ? Object.entries(step.delays).flatMap(([to, delays]) =>
          (delays ?? []).map((delay, copy) => ({
            id: step.id,
            copy,
            from: HOME[step.client],
            to: to as ReplicaName,
            sentAt: step.at,
            arrivesAt: step.at + delay,
          })),
        )
      : [],
  );
  return { params, messages, endsAt: ENDS_AT };
}

export interface ReadResult {
  readonly client: ClientName;
  readonly at: number;
  /** The cart the application shows (siblings merged by union) or the like count. */
  readonly value: string;
  readonly siblings: number;
}

export interface State {
  readonly replicas: Readonly<Record<ReplicaName, ReplicaState>>;
  readonly reads: readonly ReadResult[];
  readonly last:
    | { readonly kind: "write"; readonly client: ClientName; readonly op: Op }
    | {
        readonly kind: "merge";
        readonly id: string;
        readonly to: ReplicaName;
        readonly copy: number;
      }
    | { readonly kind: "read"; readonly client: ClientName }
    | null;
}

/** The value an application reads: the cart (siblings merged by union) or the like count. */
export function readValue(replica: ReplicaState): string {
  if (replica.type === "g-counter") return String(gValue(replica.state));
  if (replica.type === "mv-register")
    return [...new Set(replica.state.flatMap((version) => version.value))].join(",");
  return cartOf(replica).join(",");
}

/** Replays the run up to `now` (ms). */
export function stateAt(trace: Trace, now: number): State {
  const script = steps(trace.params);
  const replicas: Record<ReplicaName, ReplicaState> = {
    r1: initial(trace.params.type),
    r2: initial(trace.params.type),
    r3: initial(trace.params.type),
  };
  const sent = new Map<string, ReplicaState>();
  const reads: ReadResult[] = [];
  let last: State["last"] = null;

  // Steps come before arrivals at the same time; arrivals keep their send order.
  const events = [
    ...script.map((step, order) => ({ at: step.at, rank: 0, order, step })),
    ...trace.messages.map((message, order) => ({ at: message.arrivesAt, rank: 1, order, message })),
  ]
    .filter((event) => event.at <= now)
    .sort((a, b) => a.at - b.at || a.rank - b.rank || a.order - b.order);

  for (const event of events) {
    if ("message" in event) {
      const { message } = event;
      replicas[message.to] = merge(replicas[message.to], sent.get(message.id)!);
      last = { kind: "merge", id: message.id, to: message.to, copy: message.copy };
      continue;
    }
    const { step } = event;
    const home = HOME[step.client];
    if (step.kind === "write") {
      replicas[home] = apply(replicas[home], step.op, step.at, home);
      sent.set(step.id, replicas[home]);
      last = { kind: "write", client: step.client, op: step.op };
    } else {
      const replica = replicas[home];
      reads.push({
        client: step.client,
        at: step.at,
        value: readValue(replica),
        siblings: replica.type === "mv-register" ? replica.state.length : 1,
      });
      last = { kind: "read", client: step.client };
    }
  }
  return { replicas, reads, last };
}

export function inFlight(trace: Trace, now: number): (Message & { readonly t: number })[] {
  return trace.messages
    .filter((message) => message.sentAt <= now && now < message.arrivesAt)
    .map((message) => ({
      ...message,
      t: (now - message.sentAt) / (message.arrivesAt - message.sentAt),
    }));
}

/** Whether the replicas would show different values. */
export function diverged(state: State): boolean {
  const values = REPLICAS.map((name) => {
    const replica = state.replicas[name];
    return replica.type === "mv-register"
      ? replica.state
          .map((version) => version.value.join(","))
          .sort()
          .join("|")
      : readValue(replica);
  });
  return new Set(values).size > 1;
}

/** How long the end of a run stays on screen before the loop starts again. */
export const HOLD_MS = 2_400;

export const THUMBNAIL_PARAMS: Params = DEFAULT_PARAMS;

export const THUMBNAIL_SCENARIO = {
  endsAt: ENDS_AT,
  holdMs: 2_200,
  get periodMs() {
    return this.endsAt + this.holdMs;
  },
  /** Reduced motion: the end, every replica at {eggs}. */
  get stillAtMs() {
    return this.endsAt;
  },
};
