import {
  PartitionLog,
  type TransactionState,
} from "@/snippets/delivery-semantics/deliverySemantics";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): two consumers side by side, same input, same crash.
 * - Start: a partition holds orders o-1, o-2 and o-3; each consumer writes a receipt per order.
 * - Event: both crash in the gap between their two steps for o-2. The left one committed the
 *   offset first (commit-before-process), the right one processed first (commit-after-process).
 * - Notice: after the restart the left lane has no receipt for o-2 (at most once) and the right
 *   lane has two (at least once).
 */

/**
 * Delivery semantics simulation, in two parts that share the step clock.
 *
 * Consumer part: one consumer of a three-record partition writes a receipt record to an output
 * topic and sends an email per order. The reader picks when it commits its offset and where it
 * crashes while handling o-2. Rules:
 * - Each record takes three steps: poll, then the mode's two steps in order.
 *   commit-before-process: commit (commitSync offset + 1), then process.
 *   commit-after-process: process, then commit.
 *   transactional: process inside a transaction (receipt sent with transactional.id), then commit
 *   (sendOffsetsToTransaction + commitTransaction, one step).
 * - process writes the receipt and sends the email. The email is never part of a transaction.
 * - A crash loses nothing committed. After RESTART_MS the consumer restarts from the committed
 *   offset; in transactional mode initTransactions first aborts the transaction left open.
 * - Receipts are counted as a read_committed consumer of the output topic sees them.
 *
 * Producer part: a producer sends p-1 and p-2 to one partition. With fault "ack-lost" the broker
 * writes p-1 but its acknowledgement never arrives, so the producer resends after
 * request.timeout.ms. With enable.idempotence the resend carries the same producer id and
 * sequence number and the broker acknowledges it without writing it again.
 *
 * Both parts call PartitionLog from the TypeScript example, so the stage and the code agree.
 */

/** Duration of one step on the stage. */
export const STEP_MS = 300;
/** Down time before a crashed consumer is back and polling. */
export const RESTART_MS = 2 * STEP_MS;

/* ---------- Consumer part ---------- */

export type CommitMode = "commit-before-process" | "commit-after-process" | "transactional";
export const COMMIT_MODES: readonly CommitMode[] = [
  "commit-before-process",
  "commit-after-process",
  "transactional",
];

/** Crash right after this step while handling CRASH_OFFSET. */
export type CrashPoint = "none" | "after-commit" | "after-process";
export const CRASH_POINTS: readonly CrashPoint[] = ["none", "after-commit", "after-process"];

export interface ConsumerParams {
  readonly mode: CommitMode;
  readonly crashAt: CrashPoint;
}

export const ORDERS: readonly string[] = ["o-1", "o-2", "o-3"];
/** The record the crash happens on (o-2). */
export const CRASH_OFFSET = 1;

/** The crash in the gap between a mode's two steps: the one that changes the outcome. */
export const GAP_CRASH: Readonly<Record<CommitMode, CrashPoint>> = {
  "commit-before-process": "after-commit",
  "commit-after-process": "after-process",
  transactional: "after-process",
};

/** Real config and API names the stage labels with. */
export const CONFIG_NAMES = {
  autoCommit: "enable.auto.commit=false",
  commit: "commitSync",
  transactionalId: "transactional.id",
  sendOffsets: "sendOffsetsToTransaction",
  isolation: "isolation.level=read_committed",
  idempotence: "enable.idempotence",
  requestTimeout: "request.timeout.ms",
} as const;

type ConsumerStep = "poll" | "commit" | "process";

const STEPS: Readonly<Record<CommitMode, readonly ConsumerStep[]>> = {
  "commit-before-process": ["poll", "commit", "process"],
  "commit-after-process": ["poll", "process", "commit"],
  transactional: ["poll", "process", "commit"],
};

export interface OutputRecord {
  readonly offset: number;
  readonly order: string;
  /** "none" for a receipt written outside a transaction. */
  readonly transaction: TransactionState | "none";
}

export interface ConsumerState {
  /** Next offset the group restarts from. */
  readonly committedOffset: number;
  /** The input offset being handled, or null between records and while down. */
  readonly current: number | null;
  readonly down: boolean;
  /** Every receipt in the output log, aborted ones included. */
  readonly output: readonly OutputRecord[];
  /** Receipts a read_committed consumer of the output topic sees, by order. */
  readonly visibleReceipts: readonly string[];
  /** Emails sent, by order, in sending order. */
  readonly emails: readonly string[];
  readonly counters: {
    readonly polls: number;
    readonly commits: number;
    readonly crashes: number;
    readonly aborts: number;
  };
}

export type ConsumerEventKind = ConsumerStep | "crash" | "restart" | "abort" | "caught-up";

export interface ConsumerEvent {
  readonly at: number;
  readonly kind: ConsumerEventKind;
  readonly offset?: number;
  readonly state: ConsumerState;
}

export type Outcome = "exactly-once" | "lost" | "duplicated";

export interface ConsumerTrace {
  readonly events: readonly ConsumerEvent[];
  readonly initial: ConsumerState;
  readonly final: ConsumerState;
  /** Judged by the receipts a read_committed reader sees. */
  readonly outcome: Outcome;
  /** True when some order's email went out more than once. */
  readonly emailRepeated: boolean;
  readonly endsAt: number;
}

const INITIAL_CONSUMER: ConsumerState = {
  committedOffset: 0,
  current: null,
  down: false,
  output: [],
  visibleReceipts: [],
  emails: [],
  counters: { polls: 0, commits: 0, crashes: 0, aborts: 0 },
};

/** Runs the consumer over the three orders. Pure: the same params give the same trace. */
export function runConsumer(params: ConsumerParams): ConsumerTrace {
  const log = new PartitionLog();
  const transactional = params.mode === "transactional";
  const events: ConsumerEvent[] = [];
  let state = INITIAL_CONSUMER;
  let t = 0;
  let crashPending = params.crashAt;
  let attempt = 0;
  let openTransaction: string | undefined;

  const outputView = (): Pick<ConsumerState, "output" | "visibleReceipts"> => ({
    output: log.read("read_uncommitted").map((record) => ({
      offset: record.offset,
      order: record.value,
      transaction:
        record.transactionId === undefined
          ? "none"
          : (log.transactionState(record.transactionId) ?? "none"),
    })),
    visibleReceipts: log.read("read_committed").map((record) => record.value),
  });
  const emit = (kind: ConsumerEventKind, change: Partial<ConsumerState>, offset?: number) => {
    state = { ...state, ...change };
    events.push({ at: t, kind, ...(offset === undefined ? {} : { offset }), state });
  };
  const counted = (key: keyof ConsumerState["counters"]) => ({
    counters: { ...state.counters, [key]: state.counters[key] + 1 },
  });

  let position = 0;
  for (let guard = 0; guard < 20; guard += 1) {
    if (position >= ORDERS.length) {
      t += STEP_MS;
      emit("caught-up", { current: null });
      break;
    }
    const offset = position;
    const order = ORDERS[offset] ?? "";
    let crashed = false;
    for (const step of STEPS[params.mode]) {
      t += STEP_MS;
      if (step === "poll") {
        emit("poll", { current: offset, ...counted("polls") }, offset);
      } else if (step === "commit") {
        if (transactional && openTransaction) {
          log.endTransaction(openTransaction, "committed");
          openTransaction = undefined;
        }
        emit(
          "commit",
          { committedOffset: offset + 1, ...counted("commits"), ...outputView() },
          offset,
        );
      } else {
        if (transactional) {
          attempt += 1;
          openTransaction = `txn-${attempt}`;
        }
        log.append(order, undefined, openTransaction);
        emit("process", { emails: [...state.emails, order], ...outputView() }, offset);
      }
      if (offset === CRASH_OFFSET && crashPending === `after-${step}`) {
        crashPending = "none";
        crashed = true;
        emit("crash", { down: true, current: null, ...counted("crashes") }, offset);
        break;
      }
    }
    if (!crashed) {
      position = offset + 1;
      continue;
    }
    t += RESTART_MS;
    emit("restart", { down: false });
    if (openTransaction) {
      // initTransactions: the coordinator finishes the previous instance's open transaction.
      log.endTransaction(openTransaction, "aborted");
      openTransaction = undefined;
      emit("abort", { ...counted("aborts"), ...outputView() });
    }
    position = state.committedOffset;
  }

  const counts = ORDERS.map(
    (order) => state.visibleReceipts.filter((receipt) => receipt === order).length,
  );
  const outcome: Outcome = counts.some((count) => count === 0)
    ? "lost"
    : counts.some((count) => count > 1)
      ? "duplicated"
      : "exactly-once";
  return {
    events,
    initial: INITIAL_CONSUMER,
    final: state,
    outcome,
    emailRepeated: ORDERS.some(
      (order) => state.emails.filter((email) => email === order).length > 1,
    ),
    endsAt: t,
  };
}

/** Every mode and crash point with its outcome: the table under the stage. */
export function consumerOutcomeTable(): readonly {
  readonly mode: CommitMode;
  readonly crashAt: CrashPoint;
  readonly outcome: Outcome;
  readonly emailRepeated: boolean;
}[] {
  return COMMIT_MODES.flatMap((mode) =>
    CRASH_POINTS.map((crashAt) => {
      const trace = runConsumer({ mode, crashAt });
      return { mode, crashAt, outcome: trace.outcome, emailRepeated: trace.emailRepeated };
    }),
  );
}

/* ---------- Producer part ---------- */

export type ProducerFault = "none" | "ack-lost";
export const PRODUCER_FAULTS: readonly ProducerFault[] = ["none", "ack-lost"];

export interface ProducerParams {
  /** enable.idempotence */
  readonly enableIdempotence: boolean;
  readonly fault: ProducerFault;
}

export const PRODUCER_RECORDS: readonly string[] = ["p-1", "p-2"];
/** request.timeout.ms on the stage: how long the producer waits for an ack before resending. */
export const REQUEST_TIMEOUT_MS = 3 * STEP_MS;
/** The producer id the broker hands out when idempotence is on. */
export const PRODUCER_ID = 7;

export interface ProducerState {
  /** The partition log, in offset order. */
  readonly log: readonly string[];
  /** Records the producer has an ack for. */
  readonly acked: readonly string[];
  readonly counters: {
    readonly sends: number;
    readonly retries: number;
    readonly appended: number;
    readonly duplicatesDropped: number;
    readonly acksLost: number;
  };
}

export type ProducerEventKind = "append" | "duplicate" | "ack" | "ack-lost" | "timeout";

export interface ProducerEvent {
  /** When it arrives (the step happens). */
  readonly at: number;
  /** When it left its sender: the stage draws it in flight from `sentAt` to `at`. */
  readonly sentAt: number;
  readonly kind: ProducerEventKind;
  readonly record: string;
  /** Sequence number on the batch, when idempotence is on. */
  readonly sequence?: number;
  readonly state: ProducerState;
}

export interface ProducerTrace {
  readonly events: readonly ProducerEvent[];
  readonly initial: ProducerState;
  readonly final: ProducerState;
  readonly endsAt: number;
}

const INITIAL_PRODUCER: ProducerState = {
  log: [],
  acked: [],
  counters: { sends: 0, retries: 0, appended: 0, duplicatesDropped: 0, acksLost: 0 },
};

/** Sends p-1 then p-2, one in flight at a time. Pure: the same params give the same trace. */
export function runProducer(params: ProducerParams): ProducerTrace {
  const log = new PartitionLog();
  const events: ProducerEvent[] = [];
  let state = INITIAL_PRODUCER;
  const bump = (key: keyof ProducerState["counters"], by = 1) => ({
    ...state.counters,
    [key]: state.counters[key] + by,
  });
  const emit = (event: Omit<ProducerEvent, "state">, change: Partial<ProducerState>) => {
    state = { ...state, ...change };
    events.push({ ...event, state });
  };

  let t = 0;
  for (const [sequence, record] of PRODUCER_RECORDS.entries()) {
    const seq = params.enableIdempotence ? { sequence } : {};
    let sentAt = t;
    let ackLost = params.fault === "ack-lost" && sequence === 0;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const arrives = sentAt + STEP_MS;
      const result = log.append(
        record,
        params.enableIdempotence ? { producerId: PRODUCER_ID, sequence } : undefined,
      );
      emit(
        {
          at: arrives,
          sentAt,
          kind: result === "appended" ? "append" : "duplicate",
          record,
          ...seq,
        },
        result === "appended"
          ? {
              log: log.read("read_uncommitted").map((entry) => entry.value),
              counters: { ...bump("appended"), sends: state.counters.sends + 1 },
            }
          : { counters: { ...bump("duplicatesDropped"), sends: state.counters.sends + 1 } },
      );
      if (ackLost) {
        ackLost = false;
        emit(
          { at: arrives + STEP_MS, sentAt: arrives, kind: "ack-lost", record, ...seq },
          { counters: bump("acksLost") },
        );
        const resendAt = sentAt + REQUEST_TIMEOUT_MS;
        emit(
          { at: resendAt, sentAt: resendAt, kind: "timeout", record, ...seq },
          { counters: bump("retries") },
        );
        sentAt = resendAt;
        continue;
      }
      emit(
        { at: arrives + STEP_MS, sentAt: arrives, kind: "ack", record, ...seq },
        { acked: [...state.acked, record] },
      );
      t = arrives + STEP_MS;
      break;
    }
  }
  const ordered = events
    .map((event, position) => ({ event, position }))
    .toSorted((left, right) => left.event.at - right.event.at || left.position - right.position)
    .map(({ event }) => event);
  return { events: ordered, initial: INITIAL_PRODUCER, final: state, endsAt: t };
}

/* ---------- Helpers for the stage ---------- */

/** State at time `ms`: the last event at or before it. */
export function stateAt<S, E extends { at: number; state: S }>(
  trace: { events: readonly E[]; initial: S },
  ms: number,
): { state: S; index: number } {
  let index = -1;
  for (const [position, event] of trace.events.entries()) {
    if (event.at <= ms) index = position;
  }
  return { state: trace.events[index]?.state ?? trace.initial, index };
}

/** Producer requests and acks that have left their sender but not arrived at `ms`. */
export function inFlightAt(trace: ProducerTrace, ms: number): readonly ProducerEvent[] {
  return trace.events.filter((event) => event.sentAt <= ms && ms < event.at);
}

/** The scenario the catalog thumbnail replays: the same gap crash under both commit orders. */
export const THUMBNAIL_SCENARIO = {
  lanes: [
    { mode: "commit-before-process", crashAt: "after-commit" },
    { mode: "commit-after-process", crashAt: "after-process" },
  ],
  periodMs: 4_800,
  /** Shown when motion is reduced: both lanes have finished. */
  stillAtMs: 4_200,
} as const satisfies {
  lanes: readonly [ConsumerParams, ConsumerParams];
  periodMs: number;
  stillAtMs: number;
};
