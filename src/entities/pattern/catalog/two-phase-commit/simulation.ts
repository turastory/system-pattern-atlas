import {
  decide,
  recoveryDecision,
  type Decision,
  type Vote,
} from "@/snippets/two-phase-commit/twoPhaseCommit";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: a transfer debits accounts-1 and credits accounts-2. The coordinator sends PREPARE;
 *   both participants run PREPARE TRANSACTION, vote yes and keep their row locks.
 * - Event: the coordinator crashes before it logs a decision. Another transaction tries to update
 *   the same row on accounts-2 and waits.
 * - Notice: both participants stay in doubt, holding locks, for the whole outage. When the
 *   coordinator restarts it finds no logged decision, rolls both back (presumed abort), and only
 *   then does the waiting writer get the row.
 */

/**
 * Two-phase commit simulation: one coordinator, two PostgreSQL participants and one concurrent
 * writer on accounts-2. The commit decision and the recovery decision come from decide and
 * recoveryDecision in the TypeScript example, so the stage and the code agree.
 *
 * Rules the model follows:
 * - A message takes STEP_MS. Both participants hold their row lock from the start (their local
 *   work is done). PREPARE arrives at STEP_MS; a participant that votes no, or whose
 *   max_prepared_transactions is 0, rolls back and releases its lock at once. A yes voter is in
 *   doubt from then until COMMIT PREPARED or ROLLBACK PREPARED arrives.
 * - Votes reach the coordinator at 2 * STEP_MS; it logs the decision and sends phase 2.
 * - Crash points: "before-decision" (votes arrive, nothing logged), "after-decision" (logged,
 *   nothing sent), "mid-commit" (phase 2 sent to accounts-1 only). The coordinator restarts
 *   after `recoveryMs`, reads its log and sends the recovery decision to every participant
 *   still in doubt; it arrives one hop later.
 * - The writer asks for the row at `writerAtMs`. It gets it when accounts-2 releases its lock,
 *   or fails after lock_timeout (0 waits forever, as in PostgreSQL).
 */

export type CrashPoint = "none" | "before-decision" | "after-decision" | "mid-commit";
export const CRASH_POINTS: readonly CrashPoint[] = [
  "none",
  "before-decision",
  "after-decision",
  "mid-commit",
];

export type ParticipantName = "accounts-1" | "accounts-2";
export const PARTICIPANTS: readonly ParticipantName[] = ["accounts-1", "accounts-2"];

export interface SimulationParams {
  readonly crashAt: CrashPoint;
  /** A participant whose PREPARE fails (say, a CHECK constraint). */
  readonly voteNo: ParticipantName | "none";
  /** max_prepared_transactions on both participants; 0 disables PREPARE TRANSACTION. */
  readonly maxPreparedTransactions: number;
  /** How long the coordinator stays down before it restarts and recovers. */
  readonly recoveryMs: number;
  readonly writerAtMs: number;
  /** lock_timeout of the writer's session, in ms; 0 waits forever. */
  readonly lockTimeoutMs: number;
}

/** The parameter names the stage labels with (two_phase_commit.sql, PostgreSQL settings). */
export const CONFIG_NAMES = {
  maxPreparedTransactions: "max_prepared_transactions",
  lockTimeoutMs: "lock_timeout",
} as const satisfies Partial<Record<keyof SimulationParams, string>>;

export const DEFAULT_PARAMS: SimulationParams = {
  crashAt: "before-decision",
  voteNo: "none",
  maxPreparedTransactions: 100,
  recoveryMs: 3000,
  writerAtMs: 1000,
  lockTimeoutMs: 0,
};

export const STEP_MS = 400;
export const AMOUNT = 100;
export const INITIAL_BALANCES: Readonly<Record<ParticipantName, number>> = {
  "accounts-1": 500,
  "accounts-2": 0,
};
const DELTA: Readonly<Record<ParticipantName, number>> = {
  "accounts-1": -AMOUNT,
  "accounts-2": AMOUNT,
};

export type ParticipantStatus = "working" | "prepared" | "committed" | "aborted";
export type CoordinatorStatus = "preparing" | "committing" | "aborting" | "down" | "done";
export type WriterStatus = "idle" | "waiting" | "granted" | "timed-out";

export interface ParticipantView {
  readonly status: ParticipantStatus;
  readonly locked: boolean;
  /** Committed balance: what other sessions read. */
  readonly balance: number;
}

export interface StageState {
  readonly coordinator: { readonly status: CoordinatorStatus; readonly logged: Decision | null };
  readonly participants: Readonly<Record<ParticipantName, ParticipantView>>;
  readonly writer: WriterStatus;
}

export type Actor = "coordinator" | ParticipantName | "writer";

export type EventKind =
  | "prepared"
  /** PREPARE failed: the participant rolled back and votes no. */
  | "vote-no"
  | "vote"
  | "log-decision"
  | "crash"
  | "recover"
  | "commit-prepared"
  | "rollback-prepared"
  | "ack"
  /** The coordinator has every ack. */
  | "done"
  | "writer-wait"
  | "writer-granted"
  | "writer-timeout";

export interface TraceEvent {
  readonly at: number;
  /** When the message left `from`; equal to `at` for local events. */
  readonly sentAt: number;
  readonly from: Actor;
  readonly to: Actor;
  readonly kind: EventKind;
  readonly state: StageState;
}

export interface Outcome {
  readonly decision: Decision;
  /** Both participants ended the same way. */
  readonly atomic: boolean;
  /** How long each participant held its lock while prepared (in doubt). */
  readonly inDoubtMs: Readonly<Record<ParticipantName, number>>;
  readonly writer: "granted" | "timed-out";
  readonly writerWaitMs: number;
}

export interface Trace {
  readonly events: readonly TraceEvent[];
  readonly initial: StageState;
  readonly final: StageState;
  readonly outcome: Outcome;
  readonly endsAt: number;
}

export const INITIAL: StageState = {
  coordinator: { status: "preparing", logged: null },
  participants: {
    "accounts-1": { status: "working", locked: true, balance: INITIAL_BALANCES["accounts-1"] },
    "accounts-2": { status: "working", locked: true, balance: INITIAL_BALANCES["accounts-2"] },
  },
  writer: "idle",
};

interface Planned {
  readonly at: number;
  readonly sentAt: number;
  readonly from: Actor;
  readonly to: Actor;
  readonly kind: EventKind;
  readonly apply: (state: StageState) => StageState;
}

const setParticipant = (
  state: StageState,
  name: ParticipantName,
  change: Partial<ParticipantView>,
): StageState => ({
  ...state,
  participants: { ...state.participants, [name]: { ...state.participants[name], ...change } },
});

/** Runs one distributed transaction. Pure: the same params give the same trace. */
export function runScenario(params: SimulationParams): Trace {
  const planned: Planned[] = [];
  const push = (item: Planned) => planned.push(item);
  const preparedAt: Partial<Record<ParticipantName, number>> = {};
  const finishedAt: Partial<Record<ParticipantName, number>> = {};
  const finalStatus: Partial<Record<ParticipantName, ParticipantStatus>> = {};

  // Phase 1.
  const votes: Vote[] = [];
  for (const name of PARTICIPANTS) {
    const ok = params.maxPreparedTransactions > 0 && params.voteNo !== name;
    votes.push(ok ? "yes" : "no");
    if (ok) preparedAt[name] = STEP_MS;
    else {
      finishedAt[name] = STEP_MS;
      finalStatus[name] = "aborted";
    }
    push({
      at: STEP_MS,
      sentAt: 0,
      from: "coordinator",
      to: name,
      kind: ok ? "prepared" : "vote-no",
      apply: (s) =>
        setParticipant(s, name, ok ? { status: "prepared" } : { status: "aborted", locked: false }),
    });
    push({
      at: 2 * STEP_MS,
      sentAt: STEP_MS,
      from: name,
      to: "coordinator",
      kind: "vote",
      apply: (s) => s,
    });
  }
  const decision = decide(votes);
  const decidedAt = 2 * STEP_MS;
  const inDoubt = PARTICIPANTS.filter((name) => preparedAt[name] !== undefined);

  const sendPhase2 = (to: ParticipantName, sentAt: number, outcome: Decision) => {
    const at = sentAt + STEP_MS;
    finishedAt[to] = at;
    finalStatus[to] = outcome === "commit" ? "committed" : "aborted";
    push({
      at,
      sentAt,
      from: "coordinator",
      to,
      kind: outcome === "commit" ? "commit-prepared" : "rollback-prepared",
      apply: (s) =>
        setParticipant(s, to, {
          status: outcome === "commit" ? "committed" : "aborted",
          locked: false,
          balance: s.participants[to].balance + (outcome === "commit" ? DELTA[to] : 0),
        }),
    });
    push({
      at: at + STEP_MS,
      sentAt: at,
      from: to,
      to: "coordinator",
      kind: "ack",
      apply: (s) => s,
    });
  };
  const coordinator = (status: CoordinatorStatus, logged?: Decision) => (s: StageState) => ({
    ...s,
    coordinator: { status, logged: logged ?? s.coordinator.logged },
  });
  const phase2Status = (d: Decision): CoordinatorStatus =>
    d === "commit" ? "committing" : "aborting";

  const logs = params.crashAt !== "before-decision";
  if (logs) {
    push({
      at: decidedAt,
      sentAt: decidedAt,
      from: "coordinator",
      to: "coordinator",
      kind: "log-decision",
      apply: coordinator(phase2Status(decision), decision),
    });
  }

  // Phase 2, up to the crash.
  const sentBeforeCrash: ParticipantName[] =
    params.crashAt === "none"
      ? inDoubt
      : params.crashAt === "mid-commit"
        ? inDoubt.filter((name) => name === "accounts-1")
        : [];
  for (const name of sentBeforeCrash) sendPhase2(name, decidedAt, decision);

  let ended = decision;
  if (params.crashAt !== "none") {
    push({
      at: decidedAt,
      sentAt: decidedAt,
      from: "coordinator",
      to: "coordinator",
      kind: "crash",
      apply: coordinator("down"),
    });
    const restartAt = decidedAt + params.recoveryMs;
    const recovered = recoveryDecision(logs ? decision : undefined);
    ended = recovered;
    push({
      at: restartAt,
      sentAt: restartAt,
      from: "coordinator",
      to: "coordinator",
      kind: "recover",
      apply: coordinator(phase2Status(recovered), recovered),
    });
    for (const name of inDoubt.filter((n) => !sentBeforeCrash.includes(n))) {
      sendPhase2(name, restartAt, recovered);
    }
  }
  const lastAck = Math.max(...planned.map((p) => p.at));
  push({
    at: lastAck,
    sentAt: lastAck,
    from: "coordinator",
    to: "coordinator",
    kind: "done",
    apply: coordinator("done"),
  });

  // The writer on accounts-2.
  const releasedAt = finishedAt["accounts-2"] ?? Infinity;
  const timeoutAt = params.lockTimeoutMs > 0 ? params.writerAtMs + params.lockTimeoutMs : Infinity;
  let writer: Outcome["writer"] = "granted";
  let writerWaitMs = 0;
  if (releasedAt <= params.writerAtMs) {
    push(writerEvent(params.writerAtMs, "writer-granted", "granted"));
  } else {
    push(writerEvent(params.writerAtMs, "writer-wait", "waiting"));
    if (timeoutAt < releasedAt) {
      writer = "timed-out";
      writerWaitMs = params.lockTimeoutMs;
      push(writerEvent(timeoutAt, "writer-timeout", "timed-out"));
    } else {
      writerWaitMs = releasedAt - params.writerAtMs;
      push(writerEvent(releasedAt, "writer-granted", "granted"));
    }
  }

  const ordered = planned
    .map((item, position) => ({ item, position }))
    .toSorted((a, b) => a.item.at - b.item.at || a.position - b.position)
    .map(({ item }) => item);
  let state = INITIAL;
  const events: TraceEvent[] = ordered.map(({ apply, ...event }) => {
    state = apply(state);
    return { ...event, state };
  });

  const inDoubtMs = Object.fromEntries(
    PARTICIPANTS.map((name) => {
      const from = preparedAt[name];
      return [name, from === undefined ? 0 : (finishedAt[name] ?? from) - from];
    }),
  ) as Record<ParticipantName, number>;
  return {
    events,
    initial: INITIAL,
    final: state,
    outcome: {
      decision: ended,
      atomic: finalStatus["accounts-1"] === finalStatus["accounts-2"],
      inDoubtMs,
      writer,
      writerWaitMs,
    },
    endsAt: events.at(-1)?.at ?? 0,
  };
}

function writerEvent(at: number, kind: EventKind, writer: WriterStatus): Planned {
  return {
    at,
    sentAt: at,
    from: "writer",
    to: "accounts-2",
    kind,
    apply: (s) => ({ ...s, writer }),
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

/** Every crash point with its outcome: the table under the stage. */
export function outcomeTable(
  base: Omit<SimulationParams, "crashAt">,
): readonly { readonly crashAt: CrashPoint; readonly outcome: Outcome }[] {
  return CRASH_POINTS.map((crashAt) => ({
    crashAt,
    outcome: runScenario({ ...base, crashAt }).outcome,
  }));
}

/** The scenario the catalog thumbnail replays: a crash before the decision, then recovery. */
export const THUMBNAIL_SCENARIO = {
  runs: [DEFAULT_PARAMS],
  periodMs: 7_000,
  /** Shown when motion is reduced: recovery has released the locks. */
  stillAtMs: 6_000,
} as const satisfies { runs: readonly SimulationParams[]; periodMs: number; stillAtMs: number };
