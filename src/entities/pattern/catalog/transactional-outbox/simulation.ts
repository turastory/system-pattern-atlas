/**
 * Transactional outbox simulation: one order goes from an order service through its database
 * (`orders`, `outbox`), a relay, a broker topic and a consumer. The reader picks how the message
 * leaves the service, one step to crash right after, and whether the consumer deduplicates.
 * The run is fully determined by those choices, so every crash point has one outcome; the
 * golden tests pin them and check them against the TypeScript example running on fakes.
 *
 * Rules the model follows:
 * - A crash before COMMIT rolls the transaction back (the connection drops).
 * - The crashed process restarts after RESTART_MS, except the order service: its request is
 *   gone, and the client's retry is out of scope.
 * - The polling relay polls at multiples of `pollIntervalMs` and once right after a restart.
 *   It publishes, then marks the row sent. The CDC relay reads the change from the log after
 *   COMMIT, publishes, then stores its log position; after a restart it reads again from the
 *   last stored position.
 * - The consumer processes the topic in order from its committed offset, then commits the
 *   offset. After a restart it reads again from the committed offset.
 */

export type Mode =
  "dual-write-commit-first" | "dual-write-publish-first" | "outbox-polling" | "outbox-cdc";

export const MODES: readonly Mode[] = [
  "dual-write-commit-first",
  "dual-write-publish-first",
  "outbox-polling",
  "outbox-cdc",
];

export type Actor = "service" | "db" | "relay" | "broker" | "consumer";

export type StepId =
  /** BEGIN; INSERT INTO orders (and INSERT INTO outbox in the outbox modes). */
  | "insert"
  | "commit"
  /** The service itself publishes to the broker (dual write). */
  | "publish-direct"
  /** Polling relay: SELECT ... WHERE sent_at IS NULL. */
  | "poll"
  /** CDC relay: reads the committed INSERT from the transaction log. */
  | "read-log"
  /** Relay publishes; the broker acknowledges. */
  | "publish"
  /** Polling relay: UPDATE outbox SET sent_at = now(). */
  | "mark-sent"
  /** CDC relay: stores the log position it has published up to. */
  | "store-position"
  /** Consumer handles the message (applies the effect, or skips a known id). */
  | "consume"
  | "commit-offset";

/** Where a run can crash, per mode, in step order. "none" runs without a crash. */
export type CrashPoint = StepId | "none";

const PRODUCER_STEPS: Record<Mode, readonly StepId[]> = {
  "dual-write-commit-first": ["insert", "commit", "publish-direct"],
  "dual-write-publish-first": ["insert", "publish-direct", "commit"],
  "outbox-polling": ["insert", "commit", "poll", "publish", "mark-sent"],
  "outbox-cdc": ["insert", "commit", "read-log", "publish", "store-position"],
};

const CONSUMER_STEPS: readonly StepId[] = ["consume", "commit-offset"];

export function crashPointsFor(mode: Mode): readonly CrashPoint[] {
  return ["none", ...PRODUCER_STEPS[mode], ...CONSUMER_STEPS];
}

export const STEP_ACTOR: Record<StepId, Actor> = {
  insert: "service",
  commit: "service",
  "publish-direct": "service",
  poll: "relay",
  "read-log": "relay",
  publish: "relay",
  "mark-sent": "relay",
  "store-position": "relay",
  consume: "consumer",
  "commit-offset": "consumer",
};

export type Outcome =
  "consistent" | "rolled-back" | "lost" | "phantom" | "duplicate-applied" | "duplicate-ignored";

export interface SimulationParams {
  readonly mode: Mode;
  readonly crashAfter: CrashPoint;
  /** Polling relay only. */
  readonly pollIntervalMs: number;
  readonly idempotentConsumer: boolean;
}

/** Duration of one step on the stage. */
export const STEP_MS = 400;
/** How long a crashed process stays down before it restarts. */
export const RESTART_MS = 1200;

export type OrderRow = "none" | "pending" | "committed" | "rolled-back";

/** What the stage shows after an event. */
export interface StageState {
  readonly order: OrderRow;
  /** The outbox row, in the outbox modes. */
  readonly outbox: "none" | "pending" | "unsent" | "sent" | "rolled-back";
  /** Copies of the message in the topic, in offset order. */
  readonly topic: number;
  /** Polling relay's view: is the row marked sent. CDC relay: log position stored. */
  readonly relayDone: boolean;
  readonly consumerOffset: number;
  readonly processedIds: number;
  readonly applied: number;
  readonly deliveries: number;
  readonly down: readonly Actor[];
}

export type EventKind = StepId | "crash" | "restart" | "rollback" | "skip-duplicate";

export interface TraceEvent {
  readonly at: number;
  readonly actor: Actor;
  readonly kind: EventKind;
  /** Topic offset the event is about, for publish and consume events. */
  readonly offset?: number;
  readonly state: StageState;
}

export interface Trace {
  readonly events: readonly TraceEvent[];
  readonly outcome: Outcome;
  /** When the last event happens. */
  readonly endsAt: number;
  /** Commit to first publish, when both happened. */
  readonly publishDelayMs?: number;
}

const INITIAL: StageState = {
  order: "none",
  outbox: "none",
  topic: 0,
  relayDone: false,
  consumerOffset: 0,
  processedIds: 0,
  applied: 0,
  deliveries: 0,
  down: [],
};

/** Outcome from the end state, the same rules the cross-check applies to the TypeScript example. */
export function classifyOutcome({
  orderCommitted,
  deliveries,
  applied,
}: {
  readonly orderCommitted: boolean;
  readonly deliveries: number;
  readonly applied: number;
}): Outcome {
  if (!orderCommitted) return deliveries > 0 ? "phantom" : "rolled-back";
  if (deliveries === 0) return "lost";
  if (applied > 1) return "duplicate-applied";
  if (deliveries > 1) return "duplicate-ignored";
  return "consistent";
}

type Change = Partial<Omit<StageState, "down">>;

interface RawEvent {
  readonly at: number;
  readonly actor: Actor;
  readonly kind: EventKind;
  readonly offset?: number;
  readonly change: Change;
  /** The actor goes down (crash) or comes back up (restart). */
  readonly down?: boolean;
}

/**
 * Collects events. The producer side is recorded before the consumer side, so events are kept
 * as changes and replayed in time order at the end.
 */
class Recorder {
  readonly events: RawEvent[] = [];
  /** Latest value of each field as recorded (each field has one writer, so this is safe). */
  latest: Omit<StageState, "down"> = INITIAL;
  private crashPending: CrashPoint;

  constructor(crashAfter: CrashPoint) {
    this.crashPending = crashAfter;
  }

  emit(
    at: number,
    actor: Actor,
    kind: EventKind,
    change: Change = {},
    offset?: number,
    down?: boolean,
  ): void {
    this.latest = { ...this.latest, ...change };
    this.events.push({
      at,
      actor,
      kind,
      change,
      ...(offset === undefined ? {} : { offset }),
      ...(down === undefined ? {} : { down }),
    });
  }

  /** Records a step; returns true when the run crashes right after it (once per run). */
  step(at: number, kind: StepId, change: Change = {}, offset?: number): boolean {
    const actor = STEP_ACTOR[kind];
    this.emit(at, actor, kind, change, offset);
    if (this.crashPending !== kind) return false;
    this.crashPending = "none";
    this.emit(at, actor, "crash", {}, undefined, true);
    return true;
  }

  restart(at: number, actor: Actor): void {
    this.emit(at, actor, "restart", {}, undefined, false);
  }
}

/** Runs one order through the chosen mode. Pure: the same params give the same trace. */
export function runScenario(params: SimulationParams): Trace {
  const rec = new Recorder(params.crashAfter);
  /** When each topic copy was appended. */
  const appended: number[] = [];
  let committedAt: number | undefined;
  const outboxMode = params.mode === "outbox-polling" || params.mode === "outbox-cdc";

  // --- Order service: BEGIN; INSERT ... ---
  let t = STEP_MS;
  const insertCrashed = rec.step(t, "insert", {
    order: "pending",
    ...(outboxMode ? { outbox: "pending" as const } : {}),
  });

  const rollback = (at: number) =>
    rec.emit(at, "db", "rollback", {
      order: "rolled-back",
      ...(outboxMode ? { outbox: "rolled-back" as const } : {}),
    });

  if (insertCrashed) {
    rollback(t);
  } else if (params.mode === "dual-write-publish-first") {
    // Publish inside the open transaction, then COMMIT.
    t += STEP_MS;
    appended.push(t);
    const publishCrashed = rec.step(t, "publish-direct", { topic: 1 }, 0);
    if (publishCrashed) {
      rollback(t);
    } else {
      t += STEP_MS;
      committedAt = t;
      rec.step(t, "commit", { order: "committed" });
    }
  } else {
    t += STEP_MS;
    committedAt = t;
    const commitCrashed = rec.step(t, "commit", {
      order: "committed",
      ...(outboxMode ? { outbox: "unsent" as const } : {}),
    });
    if (params.mode === "dual-write-commit-first" && !commitCrashed) {
      t += STEP_MS;
      appended.push(t);
      rec.step(t, "publish-direct", { topic: 1 }, 0);
    }
    // After COMMIT the outbox row is durable; a service crash doesn't stop the relay.
    if (params.mode === "outbox-polling")
      runPollingRelay(rec, committedAt, params.pollIntervalMs, appended);
    if (params.mode === "outbox-cdc") runCdcRelay(rec, committedAt, appended);
  }

  runConsumer(rec, appended, params.idempotentConsumer);

  const events = replay(rec.events);
  const final = rec.latest;
  const firstPublish = appended[0];
  return {
    events,
    outcome: classifyOutcome({
      orderCommitted: final.order === "committed",
      deliveries: final.deliveries,
      applied: final.applied,
    }),
    endsAt: events.at(-1)?.at ?? 0,
    ...(committedAt !== undefined && firstPublish !== undefined && firstPublish >= committedAt
      ? { publishDelayMs: firstPublish - committedAt }
      : {}),
  };
}

function runPollingRelay(
  rec: Recorder,
  committedAt: number,
  pollIntervalMs: number,
  appended: number[],
): void {
  // First regular poll that starts at or after COMMIT (a poll that started earlier saw nothing).
  let pollStart = Math.ceil(committedAt / pollIntervalMs) * pollIntervalMs;
  for (;;) {
    let t = pollStart + STEP_MS;
    if (rec.step(t, "poll")) {
      pollStart = t + RESTART_MS;
      rec.restart(pollStart, "relay");
      continue;
    }
    t += STEP_MS;
    appended.push(t);
    if (rec.step(t, "publish", { topic: appended.length }, appended.length - 1)) {
      pollStart = t + RESTART_MS;
      rec.restart(pollStart, "relay");
      continue;
    }
    t += STEP_MS;
    if (rec.step(t, "mark-sent", { outbox: "sent", relayDone: true }))
      rec.restart(t + RESTART_MS, "relay");
    return;
  }
}

function runCdcRelay(rec: Recorder, committedAt: number, appended: number[]): void {
  let readStart = committedAt;
  for (;;) {
    let t = readStart + STEP_MS;
    if (rec.step(t, "read-log")) {
      readStart = t + RESTART_MS;
      rec.restart(readStart, "relay");
      continue;
    }
    t += STEP_MS;
    appended.push(t);
    if (rec.step(t, "publish", { topic: appended.length }, appended.length - 1)) {
      readStart = t + RESTART_MS;
      rec.restart(readStart, "relay");
      continue;
    }
    t += STEP_MS;
    if (rec.step(t, "store-position", { relayDone: true })) rec.restart(t + RESTART_MS, "relay");
    return;
  }
}

function runConsumer(rec: Recorder, appended: readonly number[], idempotent: boolean): void {
  let free = 0;
  let offset = 0;
  /** The consumer's processed_messages row for this message id. */
  let recorded = false;
  while (offset < appended.length) {
    const ready = Math.max(appended[offset] ?? 0, free);
    let t = ready + STEP_MS;
    // Every copy carries the same message id; the consumer knows it only if it records ids.
    const duplicate = idempotent && recorded;
    const deliveries = rec.latest.deliveries + 1;
    const crashed = duplicate
      ? rec.step(t, "consume", { deliveries }, offset)
      : rec.step(
          t,
          "consume",
          {
            deliveries,
            applied: rec.latest.applied + 1,
            processedIds: idempotent ? 1 : rec.latest.processedIds,
          },
          offset,
        );
    if (duplicate) rec.emit(t, "consumer", "skip-duplicate", {}, offset);
    if (idempotent) recorded = true;
    if (crashed) {
      free = t + RESTART_MS;
      rec.restart(free, "consumer");
      continue; // read again from the committed offset
    }
    t += STEP_MS;
    offset += 1;
    const offsetCrashed = rec.step(t, "commit-offset", { consumerOffset: offset }, offset - 1);
    free = offsetCrashed ? t + RESTART_MS : t;
    if (offsetCrashed) rec.restart(free, "consumer");
  }
}

/** Replays the recorded changes in time order into full stage states. */
function replay(raw: readonly RawEvent[]): TraceEvent[] {
  let state = INITIAL;
  return raw
    .toSorted((left, right) => left.at - right.at)
    .map(({ change, down, ...event }) => {
      state = { ...state, ...change };
      if (down !== undefined) {
        const others = state.down.filter((actor) => actor !== event.actor);
        state = { ...state, down: down ? [...others, event.actor] : others };
      }
      return { ...event, state };
    });
}

/** State at time `ms`: the last event at or before it. */
export function stateAt(trace: Trace, ms: number): { state: StageState; index: number } {
  let index = -1;
  for (const [position, event] of trace.events.entries()) {
    if (event.at <= ms) index = position;
  }
  return { state: trace.events[index]?.state ?? INITIAL, index };
}

/** Every crash point of a mode with its outcome: the table under the stage. */
export function outcomeTable(
  mode: Mode,
  pollIntervalMs: number,
  idempotentConsumer: boolean,
): readonly { readonly crashAfter: CrashPoint; readonly outcome: Outcome }[] {
  return crashPointsFor(mode).map((crashAfter) => ({
    crashAfter,
    outcome: runScenario({ mode, crashAfter, pollIntervalMs, idempotentConsumer }).outcome,
  }));
}

/** The scenario the catalog thumbnail replays: the relay dies between publish and mark sent. */
export const THUMBNAIL_SCENARIO = {
  params: {
    mode: "outbox-polling",
    crashAfter: "publish",
    pollIntervalMs: 1000,
    idempotentConsumer: true,
  },
  periodMs: 6_500,
  /** Shown when motion is reduced: the run has ended with two copies and one application. */
  stillAtMs: 5_000,
} as const satisfies { params: SimulationParams; periodMs: number; stillAtMs: number };
