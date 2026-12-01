import { MemoryIndex } from "@/snippets/dual-write/dualWrite";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: product 42 costs 90 in both the database and the search index. Writer A sets 100,
 *   writer B sets 120, each committing the row and then writing the index (dual write).
 * - Event: the database commits A then B, but A's index write is held up and lands after B's.
 * - Notice: the database ends at 120 and the index at 100, and nothing will ever fix it. Switch
 *   the mode to cdc and the same two updates reach the index in commit order.
 */

/**
 * Dual-write simulation: two writers update the same product row and then the same search
 * document. The reader picks how the index is fed, the order of each writer's two writes and one
 * fault. Every index write goes through MemoryIndex from the TypeScript example, which applies
 * Elasticsearch's version_type=external rule, so the stage and the code agree.
 *
 * Rules the model follows:
 * - Fixed schedule, one step every STEP_MS. Writer A's first write, then B's first write, then
 *   A's second, then B's second. The database applies commits in the order they happen.
 * - "dual-write" sends unversioned index writes: the last one to arrive wins.
 * - "versioned" sends the committed row version with version_type=external; it always commits
 *   first, since the version comes from the commit.
 * - "cdc": the writers only commit. A connector reads each commit from the log one step later and
 *   appends it to the topic; the sink indexes it one step after that, with the topic offset as the
 *   external version (key.ignore=false).
 * - Faults: "reorder" delays A's second write until after B's (in cdc it redelivers A's record
 *   after B's instead); "b-crash" kills writer B right after its first write; "b-rollback" makes B's
 *   transaction fail at COMMIT.
 */

export type Mode = "dual-write" | "versioned" | "cdc";
export const MODES: readonly Mode[] = ["dual-write", "versioned", "cdc"];

export type WriteOrder = "db-first" | "index-first";
export const WRITE_ORDERS: readonly WriteOrder[] = ["db-first", "index-first"];

export type Fault = "none" | "reorder" | "b-crash" | "b-rollback";
export const FAULTS: readonly Fault[] = ["none", "reorder", "b-crash", "b-rollback"];

export interface SimulationParams {
  readonly mode: Mode;
  /** Only "dual-write" can index first; "versioned" and "cdc" always commit first. */
  readonly writeOrder: WriteOrder;
  readonly fault: Fault;
}

export type Writer = "A" | "B";
export type Actor = Writer | "db" | "index" | "connector" | "sink";

export const PRODUCT_ID = 42;
export const INITIAL_PRICE = 90;
export const PRICES: Readonly<Record<Writer, number>> = { A: 100, B: 120 };

/** Duration of one step on the stage. */
export const STEP_MS = 300;
/** How far "reorder" pushes A's second write past B's. */
export const REORDER_DELAY_MS = 2 * STEP_MS;

export type Outcome = "consistent" | "stale-order" | "missing-update" | "phantom";

export type EventKind =
  "commit" | "rollback" | "index-write" | "index-conflict" | "read-log" | "redeliver" | "crash";

/** What the stage shows after an event. */
export interface StageState {
  readonly db: { readonly price: number; readonly version: number };
  /** Search document; version is the external version, absent for unversioned writes. */
  readonly index: { readonly price: number; readonly version: number | undefined };
  /** CDC topic records in offset order (offset 0 is the row as it was before the run). */
  readonly topic: readonly { readonly offset: number; readonly price: number }[];
  readonly down: readonly Writer[];
  readonly counters: {
    readonly commits: number;
    readonly rollbacks: number;
    readonly indexWrites: number;
    readonly conflicts: number;
  };
}

export interface TraceEvent {
  /** When the request arrives (the step happens). */
  readonly at: number;
  /** When it left its sender: the stage draws it in flight from `sentAt` to `at`. */
  readonly sentAt: number;
  readonly actor: Actor;
  /** Who sent it: a writer, the connector or the sink. */
  readonly from: Actor;
  readonly kind: EventKind;
  readonly price?: number;
  readonly version?: number;
  readonly state: StageState;
}

export interface Trace {
  readonly events: readonly TraceEvent[];
  readonly outcome: Outcome;
  readonly endsAt: number;
  /** Before the first event: the starting row, document and topic. */
  readonly initial: StageState;
  readonly final: StageState;
}

const INITIAL: StageState = {
  db: { price: INITIAL_PRICE, version: 1 },
  index: { price: INITIAL_PRICE, version: undefined },
  topic: [],
  down: [],
  counters: { commits: 0, rollbacks: 0, indexWrites: 0, conflicts: 0 },
};

type Step = "db" | "index";

interface Planned {
  readonly at: number;
  readonly writer: Writer;
  readonly step: Step;
}

/** The writers' schedule: first writes, then second writes; "reorder" delays A's second. */
function plan(params: SimulationParams): Planned[] {
  const order: readonly Step[] =
    params.mode === "dual-write" && params.writeOrder === "index-first"
      ? ["index", "db"]
      : ["db", "index"];
  const [first, second] = order as [Step, Step];
  const reorder = params.fault === "reorder" && params.mode !== "cdc";
  const steps: Planned[] = [
    { at: STEP_MS, writer: "A", step: first },
    { at: 2 * STEP_MS, writer: "B", step: first },
    { at: 3 * STEP_MS + (reorder ? REORDER_DELAY_MS : 0), writer: "A", step: second },
    { at: 4 * STEP_MS, writer: "B", step: second },
  ];
  // In cdc mode the writers only commit; the index is fed from the log.
  return steps
    .filter((planned) => params.mode !== "cdc" || planned.step === "db")
    .toSorted((left, right) => left.at - right.at);
}

/** Runs the two writers. Pure: the same params give the same trace. */
export function runScenario(params: SimulationParams): Trace {
  const index = new MemoryIndex();
  index.write(
    PRODUCT_ID,
    { id: PRODUCT_ID, price: INITIAL_PRICE },
    params.mode === "cdc" ? 0 : undefined,
  );
  if (params.mode === "versioned")
    index.write(PRODUCT_ID, { id: PRODUCT_ID, price: INITIAL_PRICE }, 1);

  let state: StageState = {
    ...INITIAL,
    index: indexView(index),
    topic: params.mode === "cdc" ? [{ offset: 0, price: INITIAL_PRICE }] : [],
  };
  const initial = state;
  const events: TraceEvent[] = [];
  const emit = (event: Omit<TraceEvent, "state">, change: Partial<StageState>) => {
    state = { ...state, ...change };
    events.push({ ...event, state });
  };
  const count = (key: keyof StageState["counters"]) => ({
    counters: { ...state.counters, [key]: state.counters[key] + 1 },
  });

  /** Writers that never reach their second write. */
  const stopped = new Set<Writer>();
  /** Committed versions, by writer, for the version each index write carries. */
  const committed: Partial<Record<Writer, number>> = {};
  /** Writers whose index write was sent (to tell a lost write from a reordered one). */
  const indexed = new Set<Writer>();
  /** Commits in order, for the connector. */
  const commits: { at: number; price: number }[] = [];

  for (const { at, writer, step } of plan(params)) {
    if (stopped.has(writer)) continue;
    const price = PRICES[writer];
    const sentAt = at - STEP_MS;
    if (step === "db") {
      if (params.fault === "b-rollback" && writer === "B") {
        emit(
          { at, sentAt, actor: "db", from: writer, kind: "rollback", price },
          count("rollbacks"),
        );
        stopped.add(writer);
        continue;
      }
      const version = state.db.version + 1;
      committed[writer] = version;
      commits.push({ at, price });
      emit(
        { at, sentAt, actor: "db", from: writer, kind: "commit", price, version },
        { db: { price, version }, ...count("commits") },
      );
    } else {
      const version = params.mode === "versioned" ? committed[writer] : undefined;
      indexed.add(writer);
      const result = index.write(PRODUCT_ID, { id: PRODUCT_ID, price }, version);
      emit(
        {
          at,
          sentAt,
          actor: "index",
          from: writer,
          kind: result === "applied" ? "index-write" : "index-conflict",
          price,
          ...(version === undefined ? {} : { version }),
        },
        { index: indexView(index), ...count(result === "applied" ? "indexWrites" : "conflicts") },
      );
    }
    if (params.fault === "b-crash" && writer === "B") {
      emit({ at, sentAt: at, actor: "B", from: "B", kind: "crash" }, { down: ["B"] });
      stopped.add(writer);
    }
  }

  if (params.mode === "cdc") runConnector(commits, params.fault === "reorder");

  function runConnector(log: readonly { at: number; price: number }[], redeliver: boolean): void {
    const records: { offset: number; price: number; readAt: number }[] = [];
    for (const { at, price } of log) {
      const readAt = at + STEP_MS;
      const offset = records.length + 1;
      records.push({ offset, price, readAt });
      emit(
        {
          at: readAt,
          sentAt: at,
          actor: "connector",
          from: "db",
          kind: "read-log",
          price,
          version: offset,
        },
        { topic: [...state.topic, { offset, price }] },
      );
      sinkWrite(readAt + STEP_MS, readAt, offset, price, "index-write");
    }
    const first = records[0];
    const last = records.at(-1);
    if (redeliver && first && last) {
      // The sink restarts from an older committed offset and sends A's record again.
      sinkWrite(
        last.readAt + 2 * STEP_MS,
        last.readAt + STEP_MS,
        first.offset,
        first.price,
        "redeliver",
      );
    }
  }

  function sinkWrite(at: number, sentAt: number, offset: number, price: number, kind: EventKind) {
    const result = index.write(PRODUCT_ID, { id: PRODUCT_ID, price }, offset);
    emit(
      {
        at,
        sentAt,
        actor: "index",
        from: "sink",
        kind: result === "applied" ? kind : "index-conflict",
        price,
        version: offset,
      },
      { index: indexView(index), ...count(result === "applied" ? "indexWrites" : "conflicts") },
    );
  }

  const ordered = events
    .map((event, position) => ({ event, position }))
    .toSorted((left, right) => left.event.at - right.event.at || left.position - right.position)
    .map(({ event }) => event);
  return {
    events: ordered,
    outcome: classify(state, commits, indexed),
    endsAt: ordered.at(-1)?.at ?? 0,
    initial,
    final: state,
  };
}

function indexView(index: MemoryIndex): StageState["index"] {
  const { doc, version } = index.get(PRODUCT_ID);
  return { price: doc?.price ?? INITIAL_PRICE, version };
}

/** Compares the final database row with the final search document. */
function classify(
  final: StageState,
  commits: readonly { price: number }[],
  indexed: ReadonlySet<Writer>,
): Outcome {
  if (final.index.price === final.db.price) return "consistent";
  const committedPrices = [INITIAL_PRICE, ...commits.map((commit) => commit.price)];
  if (!committedPrices.includes(final.index.price)) return "phantom";
  // The index holds an older committed price: was the newer write never sent, or overtaken?
  const lastWriter = (Object.keys(PRICES) as Writer[]).find(
    (writer) => PRICES[writer] === final.db.price,
  );
  return lastWriter && indexed.has(lastWriter) ? "stale-order" : "missing-update";
}

/** Events that have left their sender but not arrived at `ms`: what the stage draws in flight. */
export function inFlightAt(trace: Trace, ms: number): readonly TraceEvent[] {
  return trace.events.filter((event) => event.sentAt <= ms && ms < event.at);
}

/** State at time `ms`: the last event at or before it. */
export function stateAt(trace: Trace, ms: number): { state: StageState; index: number } {
  let index = -1;
  for (const [position, event] of trace.events.entries()) {
    if (event.at <= ms) index = position;
  }
  return { state: trace.events[index]?.state ?? trace.initial, index };
}

/** Every write order and fault of a mode with its outcome: the table under the stage. */
export function outcomeTable(mode: Mode): readonly {
  readonly writeOrder: WriteOrder;
  readonly fault: Fault;
  readonly outcome: Outcome;
}[] {
  const orders: readonly WriteOrder[] = mode === "dual-write" ? WRITE_ORDERS : ["db-first"];
  return orders.flatMap((writeOrder) =>
    FAULTS.map((fault) => ({
      writeOrder,
      fault,
      outcome: runScenario({ mode, writeOrder, fault }).outcome,
    })),
  );
}

/** The scenario the catalog thumbnail replays: two writers, A's index write lands last. */
export const THUMBNAIL_SCENARIO = {
  params: { mode: "dual-write", writeOrder: "db-first", fault: "reorder" },
  periodMs: 3_600,
  /** Shown when motion is reduced: both writes have landed and the stores disagree. */
  stillAtMs: 1_800,
} as const satisfies { params: SimulationParams; periodMs: number; stillAtMs: number };
