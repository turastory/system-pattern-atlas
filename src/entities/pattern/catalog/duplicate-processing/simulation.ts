import {
  ChargeLedger,
  idempotencyKeyFor,
  pollBudgetFits,
} from "@/snippets/duplicate-processing/billing";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): two billing consumer groups side by side, each
 * with consumers c1 and c2 on one partition holding orders o-1 to o-6, 1,000 ms per charge,
 * max.poll.interval.ms 2,500.
 * - Start: c1 owns the partition and polls a batch; c2 waits in the group.
 * - Event: on the left, max.poll.records 3 makes a batch take 3,000 ms. c1 leaves the group at
 *   2,500 ms, c2 re-reads from offset 0, and the two hand the partition back and forth.
 * - Notice: the left lane's per-order counters climb (o-1 x2, x3, ...) while o-4 to o-6 are never
 *   charged and commitSync keeps failing; the right lane (max.poll.records 2) charges each once.
 */

/**
 * Duplicate processing simulation: a Kafka consumer group "billing" with two members reads one
 * partition of orders and charges a card for each record. The reader sets max.poll.records,
 * max.poll.interval.ms, the payment call's duration, whether c1 crashes mid-batch, and whether
 * the charge carries an idempotency key.
 *
 * Rules the model follows (checked against research/verify/duplicate-processing, Kafka 4.1.1):
 * - enable.auto.commit=false. A consumer charges its batch record by record and calls
 *   commitSync() after the last one, then polls again. The partition's position after a
 *   reassignment is the last committed offset.
 * - If a consumer hasn't polled for max.poll.interval.ms, it leaves the group at that moment and
 *   the other member is assigned the partition REASSIGN_MS later (29 to 64 ms in the run, once
 *   464 ms). The member that left doesn't know yet: it finishes its batch, charging records the
 *   new owner is also reading, then its commitSync() throws CommitFailedException and it waits
 *   in the group.
 * - A crashed consumer sends nothing. The other member is assigned the partition after
 *   session.timeout.ms plus CRASH_SLACK_MS (6,998 ms after the crash in the run, with
 *   session.timeout.ms 6,000 and heartbeat.interval.ms 1,000).
 * - With an idempotency key, the payment provider moves money only for the first request per
 *   order (ChargeLedger from the TypeScript example). The call still takes chargeMs.
 */

export interface SimulationParams {
  /** max.poll.records: records one poll() returns (1 to 6 here; Kafka default 500). */
  readonly maxPollRecords: number;
  /** max.poll.interval.ms (stage scale; Kafka default 300,000). */
  readonly maxPollIntervalMs: number;
  /** How long one payment call takes. */
  readonly chargeMs: number;
  /** c1 halts after CRASH_AFTER_CHARGES charges, before commitSync(). */
  readonly crash: boolean;
  /** Each charge carries Idempotency-Key charge:<order id>. */
  readonly idempotencyKey: boolean;
}

export const DEFAULT_PARAMS: SimulationParams = {
  maxPollRecords: 3,
  maxPollIntervalMs: 2_500,
  chargeMs: 1_000,
  crash: false,
  idempotencyKey: false,
};

/** Real config names the stage labels with (billing-consumer.properties). */
export const CONFIG_NAMES = {
  maxPollRecords: "max.poll.records",
  maxPollIntervalMs: "max.poll.interval.ms",
  sessionTimeoutMs: "session.timeout.ms",
  autoCommit: "enable.auto.commit=false",
  commit: "commitSync()",
  commitFailed: "CommitFailedException",
  idempotencyKey: "Idempotency-Key",
} as const;

export const ORDERS: readonly string[] = ["o-1", "o-2", "o-3", "o-4", "o-5", "o-6"];
export const CONSUMERS = ["c1", "c2"] as const;
export type ConsumerId = (typeof CONSUMERS)[number];
export const TOPIC = "orders";

/** session.timeout.ms on the stage (the run used 6,000, the broker's minimum by default). */
export const SESSION_TIMEOUT_MS = 6_000;
/** Delay from leaving the group to the other member's assignment. */
export const REASSIGN_MS = 30;
/** Extra delay after session.timeout.ms before a crashed member's partition moves. */
export const CRASH_SLACK_MS = 1_000;
export const CRASH_AFTER_CHARGES = 2;
/** The model advances in ticks of this size. */
export const TICK_MS = 10;
/** The run stops here. */
export const HORIZON_MS = 19_000;

export type Role =
  /** Assigned the partition and in the group. */
  | "owner"
  /** In the group without the partition. */
  | "standby"
  /** Left the group on the poll timeout but still charging its old batch. */
  | "left"
  | "crashed";

export interface ConsumerState {
  readonly id: ConsumerId;
  readonly role: Role;
  /** Orders of the batch still to charge, the one being charged first. */
  readonly batch: readonly string[];
  /** Order being charged now. */
  readonly charging: string | undefined;
  /** Time of the last poll(), or undefined if it holds no batch. */
  readonly lastPollAt: number | undefined;
  /** lastPollAt + max.poll.interval.ms while it holds a batch. */
  readonly pollDeadline: number | undefined;
}

export interface StageState {
  readonly consumers: readonly ConsumerState[];
  /** Last committed offset of group billing (the next offset to read). */
  readonly committedOffset: number;
  /** Times money moved per order, in ORDERS order. */
  readonly timesCharged: readonly number[];
  readonly counters: {
    /** Payment calls made. */
    readonly chargeCalls: number;
    /** Charges beyond the first per order. */
    readonly duplicateCharges: number;
    /** Calls the provider answered from the stored first result. */
    readonly replayed: number;
    readonly commits: number;
    readonly commitFailures: number;
    /** Times the partition moved to another member. */
    readonly reassignments: number;
  };
}

export type EventKind =
  | "poll"
  | "charged"
  | "replayed"
  | "commit"
  | "commit-failed"
  | "left-group"
  | "assigned"
  | "crash";

export interface TraceEvent {
  readonly at: number;
  readonly kind: EventKind;
  readonly consumer: ConsumerId;
  readonly order?: string;
  /** Offsets of the batch for poll; committed offset for commit. */
  readonly detail?: string;
  readonly state: StageState;
}

export interface Trace {
  readonly params: SimulationParams;
  readonly events: readonly TraceEvent[];
  readonly initial: StageState;
  readonly final: StageState;
  /** Whether max.poll.records x chargeMs fits max.poll.interval.ms (pollBudgetFits). */
  readonly budgetFits: boolean;
  /** Every order charged (or replayed) and committed. */
  readonly drained: boolean;
}

interface MutableConsumer {
  id: ConsumerId;
  role: Role;
  batch: string[];
  doneAt: number | undefined;
  lastPollAt: number | undefined;
}

/** Runs the group. Pure: the same params give the same trace. */
export function runScenario(params: SimulationParams): Trace {
  const ledger = new ChargeLedger();
  const consumers: MutableConsumer[] = CONSUMERS.map((id) => ({
    id,
    role: id === "c1" ? "owner" : "standby",
    batch: [],
    doneAt: undefined,
    lastPollAt: undefined,
  }));
  let committedOffset = 0;
  let position = 0;
  let pending: { to: MutableConsumer; at: number } | undefined;
  let c1Charges = 0;
  const counters = {
    chargeCalls: 0,
    duplicateCharges: 0,
    replayed: 0,
    commits: 0,
    commitFailures: 0,
    reassignments: 0,
  };
  const events: TraceEvent[] = [];

  const view = (): StageState => ({
    consumers: consumers.map((consumer) => ({
      id: consumer.id,
      role: consumer.role,
      batch: [...consumer.batch],
      charging: consumer.batch[0],
      lastPollAt: consumer.batch.length > 0 ? consumer.lastPollAt : undefined,
      pollDeadline:
        consumer.batch.length > 0 && consumer.lastPollAt !== undefined
          ? consumer.lastPollAt + params.maxPollIntervalMs
          : undefined,
    })),
    committedOffset,
    timesCharged: ORDERS.map((order) => ledger.timesCharged(order)),
    counters: { ...counters, duplicateCharges: ledger.duplicateCharges() },
  });
  const emit = (
    at: number,
    kind: EventKind,
    consumer: ConsumerId,
    order?: string,
    detail?: string,
  ) =>
    events.push({
      at,
      kind,
      consumer,
      ...(order === undefined ? {} : { order }),
      ...(detail === undefined ? {} : { detail }),
      state: view(),
    });

  const poll = (consumer: MutableConsumer, now: number) => {
    consumer.lastPollAt = now;
    const end = Math.min(ORDERS.length, position + params.maxPollRecords);
    if (end === position) return;
    consumer.batch = ORDERS.slice(position, end);
    emit(now, "poll", consumer.id, undefined, `offsets ${position}-${end - 1}`);
    position = end;
    consumer.doneAt = now + params.chargeMs;
  };
  const other = (consumer: MutableConsumer) => consumers.find((c) => c !== consumer);

  const initial = view();
  poll(consumers[0]!, 0);

  for (let now = TICK_MS; now <= HORIZON_MS; now += TICK_MS) {
    if (pending && now >= pending.at) {
      const { to } = pending;
      pending = undefined;
      to.role = "owner";
      position = committedOffset;
      counters.reassignments += 1;
      emit(now, "assigned", to.id, undefined, `from offset ${committedOffset}`);
      poll(to, now);
    }

    // The deadline is checked before charges finish: a batch ending exactly at
    // max.poll.interval.ms is too late, as pollBudgetFits says.
    for (const consumer of consumers) {
      if (consumer.role !== "owner" || consumer.batch.length === 0) continue;
      if (consumer.lastPollAt === undefined) continue;
      if (now < consumer.lastPollAt + params.maxPollIntervalMs) continue;
      consumer.role = "left";
      emit(now, "left-group", consumer.id, undefined, "max.poll.interval.ms");
      const next = other(consumer);
      if (next && next.role === "standby" && !pending) {
        pending = { to: next, at: now + REASSIGN_MS };
      }
    }

    for (const consumer of consumers) {
      if (consumer.role === "crashed" || consumer.batch.length === 0) continue;
      if (consumer.doneAt === undefined || now < consumer.doneAt) continue;

      const order = consumer.batch[0]!;
      counters.chargeCalls += 1;
      const outcome = ledger.charge(
        order,
        params.idempotencyKey ? idempotencyKeyFor({ key: order }) : undefined,
      );
      if (outcome === "replayed") counters.replayed += 1;
      emit(now, outcome, consumer.id, order);
      consumer.batch = consumer.batch.slice(1);
      consumer.doneAt = consumer.batch.length > 0 ? now + params.chargeMs : undefined;

      if (consumer.id === "c1" && params.crash && ++c1Charges === CRASH_AFTER_CHARGES) {
        consumer.role = "crashed";
        consumer.batch = [];
        consumer.doneAt = undefined;
        emit(now, "crash", consumer.id, order, "halt before commitSync()");
        const next = other(consumer);
        if (next && next.role === "standby") {
          pending = { to: next, at: now + SESSION_TIMEOUT_MS + CRASH_SLACK_MS };
        }
        continue;
      }

      if (consumer.batch.length > 0) continue;
      if (consumer.role === "owner") {
        committedOffset = position;
        counters.commits += 1;
        emit(now, "commit", consumer.id, undefined, `offset ${committedOffset}`);
        poll(consumer, now);
      } else if (consumer.role === "left") {
        counters.commitFailures += 1;
        consumer.role = "standby";
        consumer.lastPollAt = undefined;
        emit(now, "commit-failed", consumer.id, undefined, "CommitFailedException");
        // Its next poll() rejoins the group; if nobody owns the partition, it gets it.
        const owner = consumers.find((c) => c.role === "owner");
        if (!owner && !pending) pending = { to: consumer, at: now + REASSIGN_MS };
      }
    }
  }

  const final = events.at(-1)?.state ?? initial;
  return {
    params,
    events,
    initial,
    final,
    budgetFits: pollBudgetFits({
      maxPollRecords: params.maxPollRecords,
      slowestRecordMs: params.chargeMs,
      maxPollIntervalMs: params.maxPollIntervalMs,
    }),
    drained: final.committedOffset === ORDERS.length,
  };
}

/** State at time `ms`: the last event at or before it. */
export function stateAt(trace: Trace, ms: number): { state: StageState; index: number } {
  let index = -1;
  for (const [position, event] of trace.events.entries()) {
    if (event.at <= ms) index = position;
  }
  return { state: trace.events[index]?.state ?? trace.initial, index };
}

/** The scenario the catalog thumbnail replays: the same group with a batch that overruns and one that fits. */
export const THUMBNAIL_SCENARIO = {
  lanes: [
    { ...DEFAULT_PARAMS, maxPollRecords: 3 },
    { ...DEFAULT_PARAMS, maxPollRecords: 2 },
  ],
  /** Long enough for the left lane to charge o-1 four times. */
  periodMs: 10_000,
  /** Shown when motion is reduced: the right lane is done, the left one has charged o-1 three times. */
  stillAtMs: 7_000,
} as const satisfies {
  lanes: readonly [SimulationParams, SimulationParams];
  periodMs: number;
  stillAtMs: number;
};
