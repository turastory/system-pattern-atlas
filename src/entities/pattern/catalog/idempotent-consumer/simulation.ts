/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): two consumers of the same three messages.
 * - Start: a partition holds m-1 (+100), m-2 (+50) and m-3 (+30) for one account; the expected
 *   balance is 180.
 * - Event: the consumer crashes right after committing m-2's effect, before it acks m-2, and
 *   reads again from the last committed offset after a restart.
 * - Notice: m-2 arrives a second time in both. Without a record the balance ends at 230. With
 *   processed_messages the copy is skipped and the balance ends at 180.
 */

/**
 * Idempotent consumer simulation: one consumer reads one partition of three messages for one
 * account. The reader picks how the consumer handles duplicates, one step to crash right after,
 * and how long processed ids are kept. The run is fully determined by those choices; the golden
 * tests pin every crash point and check them against the TypeScript example running on fakes.
 *
 * Rules the model follows:
 * - The consumer handles messages in offset order: receive, apply (one transaction, COMMIT),
 *   then ack (commit offset + 1). A crash loses nothing committed; after `redeliveryMs` the
 *   consumer restarts and reads again from the committed offset.
 * - "none" adds the points. "dedup-table" inserts the id into processed_messages in the same
 *   transaction and skips an id it finds. "dedup-after-commit" commits the points, then records
 *   the id in a second transaction (a common mistake). "conditional-update" sets the balance the
 *   event carries if its version is newer, with no record.
 * - A recorded id is purged `retentionMs` after it was recorded.
 */

export type Mode = "none" | "dedup-table" | "dedup-after-commit" | "conditional-update";

export const MODES: readonly Mode[] = [
  "none",
  "dedup-table",
  "dedup-after-commit",
  "conditional-update",
];

export type StepId =
  | "receive"
  /** One transaction with the effect (and the id, in dedup-table), committed. */
  | "apply"
  /** dedup-after-commit only: the id, in a second transaction. */
  | "record"
  /** Commit offset + 1 (Kafka) or delete the message (SQS). */
  | "ack";

export type CrashPoint = Exclude<StepId, "receive"> | "none";

const STEPS: Record<Mode, readonly Exclude<StepId, "receive">[]> = {
  none: ["apply", "ack"],
  "dedup-table": ["apply", "ack"],
  "dedup-after-commit": ["apply", "record", "ack"],
  "conditional-update": ["apply", "ack"],
};

export function crashPointsFor(mode: Mode): readonly CrashPoint[] {
  return ["none", ...STEPS[mode]];
}

export interface SimMessage {
  readonly id: string;
  readonly amountCents: number;
  readonly balanceCents: number;
  readonly version: number;
}

export const MESSAGES: readonly SimMessage[] = [
  { id: "m-1", amountCents: 100, balanceCents: 100, version: 1 },
  { id: "m-2", amountCents: 50, balanceCents: 150, version: 2 },
  { id: "m-3", amountCents: 30, balanceCents: 180, version: 3 },
];
export const EXPECTED_BALANCE = 180;

export interface SimulationParams {
  readonly mode: Mode;
  readonly crashAfter: CrashPoint;
  /** Which message (1 to 3) the crash happens on. */
  readonly crashOnMessage: number;
  /** Down time before the consumer restarts and the broker delivers again. */
  readonly redeliveryMs: number;
  /** How long processed_messages keeps an id. */
  readonly retentionMs: number;
}

/** The parameter names the stage labels with. */
export const CONFIG_NAMES = {
  mode: "processed_messages",
  retentionMs: "retention",
  redeliveryMs: "redelivery delay",
  crashAfter: "crash after",
} as const satisfies Partial<Record<keyof SimulationParams, string>>;

export const DEFAULT_PARAMS: SimulationParams = {
  mode: "dedup-table",
  crashAfter: "apply",
  crashOnMessage: 2,
  redeliveryMs: 1200,
  retentionMs: 10_000,
};

/** Duration of one step on the stage. */
export const STEP_MS = 400;

export type Outcome = "applied-once" | "applied-twice";

export interface StageState {
  readonly balanceCents: number;
  readonly version: number;
  /** Ids in processed_messages, oldest first. */
  readonly processed: readonly string[];
  /** Next offset to read after a restart. */
  readonly committedOffset: number;
  /** The offset being handled, or null between messages and while down. */
  readonly current: number | null;
  readonly deliveries: number;
  /** Times each message's effect was applied, by message index. */
  readonly applied: readonly number[];
  readonly down: boolean;
}

export type EventKind =
  | StepId
  | "skip-duplicate"
  /** conditional-update: version not newer, 0 rows updated. */
  | "skip-stale"
  | "crash"
  | "restart"
  /** An id left processed_messages after the retention. */
  | "purge";

export interface TraceEvent {
  readonly at: number;
  readonly kind: EventKind;
  readonly offset?: number;
  readonly state: StageState;
}

export interface Trace {
  readonly events: readonly TraceEvent[];
  readonly outcome: Outcome;
  readonly final: StageState;
  readonly endsAt: number;
}

const INITIAL: StageState = {
  balanceCents: 0,
  version: 0,
  processed: [],
  committedOffset: 0,
  current: null,
  deliveries: 0,
  applied: MESSAGES.map(() => 0),
  down: false,
};

/** Runs the partition through the chosen mode. Pure: the same params give the same trace. */
export function runScenario(params: SimulationParams): Trace {
  const events: TraceEvent[] = [];
  let state = INITIAL;
  /** When each id was recorded. */
  const recordedAt = new Map<string, number>();
  let crashPending = params.crashAfter;
  const crashIndex = params.crashOnMessage - 1;

  const emit = (at: number, kind: EventKind, change: Partial<StageState> = {}, offset?: number) => {
    state = { ...state, ...change };
    events.push({ at, kind, ...(offset === undefined ? {} : { offset }), state });
  };
  const purgeUntil = (at: number) => {
    for (const [id, recorded] of recordedAt) {
      const purgeAt = recorded + params.retentionMs;
      if (purgeAt > at) continue;
      recordedAt.delete(id);
      emit(purgeAt, "purge", { processed: state.processed.filter((p) => p !== id) });
    }
  };
  const record = (id: string, at: number) => {
    recordedAt.set(id, at);
    return { processed: [...state.processed, id] };
  };
  const applyEffect = (index: number, message: SimMessage) => ({
    balanceCents:
      params.mode === "conditional-update"
        ? message.balanceCents
        : state.balanceCents + message.amountCents,
    version: params.mode === "conditional-update" ? message.version : state.version,
    applied: state.applied.map((count, i) => (i === index ? count + 1 : count)),
  });
  /** True when the run crashes right after this step (once per run). */
  const crashes = (step: CrashPoint, index: number) => {
    if (crashPending !== step || index !== crashIndex) return false;
    crashPending = "none";
    return true;
  };

  let t = 0;
  let offset = 0;
  for (let guard = 0; offset < MESSAGES.length && guard < 20; guard += 1) {
    const message = MESSAGES[offset];
    if (!message) break;
    t += STEP_MS;
    purgeUntil(t);
    emit(t, "receive", { current: offset, deliveries: state.deliveries + 1 }, offset);

    t += STEP_MS;
    purgeUntil(t);
    let crashed = false;
    const dedup = params.mode === "dedup-table" || params.mode === "dedup-after-commit";
    if (dedup && recordedAt.has(message.id)) {
      emit(t, "skip-duplicate", {}, offset);
    } else if (params.mode === "conditional-update" && state.version >= message.version) {
      emit(t, "skip-stale", {}, offset);
    } else {
      emit(
        t,
        "apply",
        {
          ...applyEffect(offset, message),
          ...(params.mode === "dedup-table" ? record(message.id, t) : {}),
        },
        offset,
      );
      crashed = crashes("apply", offset);
      if (!crashed && params.mode === "dedup-after-commit") {
        t += STEP_MS;
        purgeUntil(t);
        emit(t, "record", record(message.id, t), offset);
        crashed = crashes("record", offset);
      }
    }

    if (!crashed) {
      t += STEP_MS;
      purgeUntil(t);
      emit(t, "ack", { committedOffset: offset + 1 }, offset);
      offset += 1;
      crashed = crashes("ack", offset - 1);
    }

    if (crashed) {
      emit(t, "crash", { down: true, current: null });
      t += params.redeliveryMs;
      purgeUntil(t);
      emit(t, "restart", { down: false });
      offset = state.committedOffset;
    } else {
      state = { ...state, current: null };
    }
  }

  return {
    events,
    outcome: state.applied.some((count) => count > 1) ? "applied-twice" : "applied-once",
    final: state,
    endsAt: events.at(-1)?.at ?? 0,
  };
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
  base: Omit<SimulationParams, "crashAfter">,
): readonly { readonly crashAfter: CrashPoint; readonly outcome: Outcome }[] {
  return crashPointsFor(base.mode).map((crashAfter) => ({
    crashAfter,
    outcome: runScenario({ ...base, crashAfter }).outcome,
  }));
}

/** The scenario the catalog thumbnail replays: crash after m-2's COMMIT, without and with a record. */
export const THUMBNAIL_SCENARIO = {
  runs: [
    { ...DEFAULT_PARAMS, mode: "none" },
    { ...DEFAULT_PARAMS, mode: "dedup-table" },
  ],
  periodMs: 7_000,
  /** Shown when motion is reduced: both runs have ended. */
  stillAtMs: 6_000,
} as const satisfies { runs: readonly SimulationParams[]; periodMs: number; stillAtMs: number };
