import {
  blockFor,
  overlaps,
  readReplicas,
  Replica,
  type Cell,
  type ConsistencyLevel,
  type ReadRepair,
} from "@/snippets/eventual-consistency/eventualConsistency";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the same run in two lanes, ONE/ONE and QUORUM/QUORUM.
 * - Start: replicas r1, r2 and r3 all hold v0; replication delay is 600 ms, r3 lags twice as much.
 * - Event: the writer writes v1, then v2. Readers A and B keep reading the key.
 * - Notice: in the ONE lane reader A's line steps back down (v2, then v1 again) and the writer
 *   misses its own v1; in the QUORUM lane every line only steps up. Replication messages arrive at
 *   the same times in both lanes; only the QUORUM lane's read repair brings r3 up to date sooner.
 */

/**
 * Eventual consistency simulation: one key on three replicas (replication_factor = 3), one writer
 * and two readers. Rules:
 * - Initial state: every replica holds v0 (timestamp 0).
 * - A write is sent to all three replicas at once (Cassandra sends writes to every replica,
 *   whatever the consistency level). Replica r_k applies it NETWORK_MS + k * replicationDelayMs
 *   after it was sent (k = 0, 1, 2), so r1 is always first and r3 always last.
 * - The writer gets its acknowledgement when blockFor(writeConsistency, 3) replicas have applied
 *   the write. It writes v1 at FIRST_WRITE_AT, reads READ_AFTER_ACK_MS after each acknowledgement,
 *   and writes v2 at SECOND_WRITE_AT or WRITE_GAP_MS after its read, whichever is later.
 * - Reads take no time. The k-th read of a client asks blockFor(readConsistency, 3) consecutive
 *   replicas starting at (offset + k) mod 3, the way a load balancer would rotate them, and keeps
 *   the newest cell. With read_repair = BLOCKING a read that asks two or more replicas writes the
 *   newest cell back to the stale ones before answering.
 * - At the same millisecond, replica applies happen first, then acknowledgements, then reads.
 * - The key has converged when every replica holds the newest write started so far. Replication
 *   messages and read repair both count.
 * - A read is stale when it is older than the newest acknowledged write; it goes back when it is
 *   older than a value the same client already saw (monotonic reads) or, for the writer, older than
 *   its own acknowledged write (read your writes). It breaks linearizability when it is stale or
 *   older than a value any earlier read returned.
 *
 * Replica state changes go through Replica and readReplicas from the TypeScript example, so the
 * stage and the code agree.
 */

export const REPLICATION_FACTOR = 3;
export const REPLICAS = ["r1", "r2", "r3"] as const;
export type ReplicaName = (typeof REPLICAS)[number];

/** One network hop, coordinator to replica, in this simulation. */
export const NETWORK_MS = 100;
export const FIRST_WRITE_AT = 200;
export const SECOND_WRITE_AT = 1_800;
export const READ_AFTER_ACK_MS = 100;
export const WRITE_GAP_MS = 300;
export const POLL_MS = 300;
/** How long the run continues after the last replica applied the last write. */
export const TAIL_MS = 600;

export const CONSISTENCY_LEVELS: readonly ConsistencyLevel[] = ["ONE", "QUORUM"];
export const REPLICATION_DELAYS_MS: readonly number[] = [200, 600, 1_200];
export const READ_REPAIRS: readonly ReadRepair[] = ["BLOCKING", "NONE"];

export interface Params {
  /** Driver basic.request.consistency for the writer's statements. */
  readonly writeConsistency: ConsistencyLevel;
  /** Driver basic.request.consistency for every read. */
  readonly readConsistency: ConsistencyLevel;
  /** Extra delay per replica: r2 gets it once, r3 twice. */
  readonly replicationDelayMs: number;
  /** Table option read_repair. */
  readonly readRepair: ReadRepair;
}

export const DEFAULT_PARAMS: Params = {
  writeConsistency: "ONE",
  readConsistency: "ONE",
  replicationDelayMs: 600,
  readRepair: "BLOCKING",
};

/** Real config names the stage labels with. */
export const CONFIG_NAMES = {
  consistency: "basic.request.consistency",
  replicationFactor: "replication_factor",
  readRepair: "read_repair",
  profile: "profiles.feed-read",
} as const;

export type ClientName = "writer" | "A" | "B";
export const CLIENTS: readonly ClientName[] = ["writer", "A", "B"];
const READERS: readonly { client: ClientName; firstAt: number; offset: number }[] = [
  { client: "A", firstAt: 150, offset: 0 },
  { client: "B", firstAt: 300, offset: 1 },
];
/** The writer's first read starts at r3, the replica that lags most. */
const WRITER_OFFSET = 2;

export const INITIAL_CELL: Cell = { value: "v0", timestamp: 0 };

export interface ReadRecord {
  readonly at: number;
  readonly client: ClientName;
  readonly contacted: readonly ReplicaName[];
  readonly value: string;
  readonly timestamp: number;
  readonly repaired: readonly ReplicaName[];
  /** Older than the newest acknowledged write. */
  readonly stale: boolean;
  /** Older than a value this client already saw. */
  readonly nonMonotonic: boolean;
  /** The writer's read is older than its own acknowledged write. */
  readonly missedOwnWrite: boolean;
  /** Stale, or older than a value any earlier read returned. */
  readonly breaksLinearizability: boolean;
}

export interface WriteRecord {
  readonly value: string;
  readonly timestamp: number;
  readonly startAt: number;
  /** When each replica applies it, r1 to r3. */
  readonly applyAt: readonly [number, number, number];
  readonly ackAt: number;
}

export interface InFlight {
  readonly value: string;
  readonly to: ReplicaName;
  readonly sentAt: number;
  readonly arrivesAt: number;
}

export interface Counters {
  readonly reads: number;
  readonly staleReads: number;
  readonly nonMonotonicReads: number;
  readonly missedOwnWrites: number;
  readonly linearizabilityViolations: number;
  readonly repairs: number;
}

export type Phase = "idle" | "replicating" | "converged";

export interface SimState {
  readonly replicas: Readonly<Record<ReplicaName, Cell>>;
  /** Writes the writer has an acknowledgement for. */
  readonly acked: readonly string[];
  readonly lastRead: Readonly<Partial<Record<ClientName, ReadRecord>>>;
  readonly counters: Counters;
  readonly phase: Phase;
}

export type EventKind = "write" | "apply" | "ack" | "read";

export interface SimEvent {
  readonly at: number;
  readonly kind: EventKind;
  readonly value?: string;
  readonly replica?: ReplicaName;
  readonly read?: ReadRecord;
  readonly state: SimState;
}

export interface Trace {
  readonly params: Params;
  readonly overlapping: boolean;
  readonly writes: readonly WriteRecord[];
  readonly reads: readonly ReadRecord[];
  readonly events: readonly SimEvent[];
  readonly initial: SimState;
  readonly final: SimState;
  /** When the last replication message of the last write arrives. */
  readonly lastApplyAt: number;
  /** When all replicas first hold the last write; read repair can make it earlier. */
  readonly convergedAt: number;
  readonly endsAt: number;
}

const ZERO: Counters = {
  reads: 0,
  staleReads: 0,
  nonMonotonicReads: 0,
  missedOwnWrites: 0,
  linearizabilityViolations: 0,
  repairs: 0,
};

const INITIAL_STATE: SimState = {
  replicas: { r1: INITIAL_CELL, r2: INITIAL_CELL, r3: INITIAL_CELL },
  acked: [],
  lastRead: {},
  counters: ZERO,
  phase: "idle",
};

function planWrite(value: string, timestamp: number, startAt: number, params: Params): WriteRecord {
  const applyAt = [0, 1, 2].map(
    (k) => startAt + NETWORK_MS + k * params.replicationDelayMs,
  ) as unknown as readonly [number, number, number];
  const ackAt = applyAt[blockFor(params.writeConsistency, REPLICATION_FACTOR) - 1] ?? applyAt[2];
  return { value, timestamp, startAt, applyAt, ackAt };
}

type Scheduled =
  | { at: number; order: 0; kind: "apply"; write: WriteRecord; replica: number }
  | { at: number; order: 1; kind: "ack"; write: WriteRecord }
  | { at: number; order: 2; kind: "write"; write: WriteRecord }
  | { at: number; order: 3; kind: "read"; client: ClientName; offset: number };

/** Runs one scenario. Pure: the same params give the same trace. */
export function run(params: Params): Trace {
  const first = planWrite("v1", 1, FIRST_WRITE_AT, params);
  const writerRead1 = first.ackAt + READ_AFTER_ACK_MS;
  const second = planWrite("v2", 2, Math.max(SECOND_WRITE_AT, writerRead1 + WRITE_GAP_MS), params);
  const writerRead2 = second.ackAt + READ_AFTER_ACK_MS;
  const writes = [first, second];
  const lastApplyAt = Math.max(...writes.flatMap((write) => write.applyAt));
  const endsAt = lastApplyAt + TAIL_MS;

  const schedule: Scheduled[] = [];
  for (const write of writes) {
    schedule.push({ at: write.startAt, order: 2, kind: "write", write });
    schedule.push({ at: write.ackAt, order: 1, kind: "ack", write });
    write.applyAt.forEach((at, replica) =>
      schedule.push({ at, order: 0, kind: "apply", write, replica }),
    );
  }
  for (const at of [writerRead1, writerRead2]) {
    schedule.push({ at, order: 3, kind: "read", client: "writer", offset: WRITER_OFFSET });
  }
  for (const reader of READERS) {
    for (let at = reader.firstAt; at <= endsAt; at += POLL_MS) {
      schedule.push({ at, order: 3, kind: "read", client: reader.client, offset: reader.offset });
    }
  }
  schedule.sort((left, right) => left.at - right.at || left.order - right.order);

  const replicas = REPLICAS.map((name) => new Replica(name, INITIAL_CELL));
  const readCount: Record<ClientName, number> = { writer: 0, A: 0, B: 0 };
  const seen: Partial<Record<ClientName, number>> = {};
  let newestAcked = 0;
  let newestReturned = 0;
  let writerAcked = 0;
  let state = INITIAL_STATE;
  const events: SimEvent[] = [];
  const reads: ReadRecord[] = [];

  const snapshot = (): SimState["replicas"] => ({
    r1: replicas[0]?.cell ?? INITIAL_CELL,
    r2: replicas[1]?.cell ?? INITIAL_CELL,
    r3: replicas[2]?.cell ?? INITIAL_CELL,
  });
  let latestStarted = 0;
  const phaseNow = (): Phase => {
    if (latestStarted === 0) return "idle";
    const agreed = replicas.every((replica) => replica.cell.timestamp === latestStarted);
    return agreed ? "converged" : "replicating";
  };

  for (const item of schedule) {
    if (item.kind === "write") {
      latestStarted = item.write.timestamp;
      state = { ...state, phase: phaseNow() };
      events.push({ at: item.at, kind: "write", value: item.write.value, state });
    } else if (item.kind === "apply") {
      const replica = replicas[item.replica];
      replica?.apply({ value: item.write.value, timestamp: item.write.timestamp });
      state = { ...state, replicas: snapshot(), phase: phaseNow() };
      events.push({
        at: item.at,
        kind: "apply",
        value: item.write.value,
        replica: REPLICAS[item.replica],
        state,
      });
    } else if (item.kind === "ack") {
      newestAcked = Math.max(newestAcked, item.write.timestamp);
      writerAcked = Math.max(writerAcked, item.write.timestamp);
      state = { ...state, acked: [...state.acked, item.write.value] };
      events.push({ at: item.at, kind: "ack", value: item.write.value, state });
    } else {
      const k = readCount[item.client];
      readCount[item.client] = k + 1;
      const size = blockFor(params.readConsistency, REPLICATION_FACTOR);
      const contacted = Array.from(
        { length: size },
        (_, step) => replicas[(item.offset + k + step) % REPLICATION_FACTOR],
      ).filter((replica): replica is Replica => replica !== undefined);
      const result = readReplicas(contacted, params.readRepair);
      const ts = result.cell.timestamp;
      const stale = ts < newestAcked;
      const nonMonotonic = ts < (seen[item.client] ?? 0);
      const missedOwnWrite = item.client === "writer" && ts < writerAcked;
      const breaksLinearizability = stale || ts < newestReturned;
      seen[item.client] = Math.max(seen[item.client] ?? 0, ts);
      newestReturned = Math.max(newestReturned, ts);
      const read: ReadRecord = {
        at: item.at,
        client: item.client,
        contacted: contacted.map((replica) => replica.name as ReplicaName),
        value: result.cell.value,
        timestamp: ts,
        repaired: result.repaired as ReplicaName[],
        stale,
        nonMonotonic,
        missedOwnWrite,
        breaksLinearizability,
      };
      reads.push(read);
      const c = state.counters;
      state = {
        ...state,
        replicas: snapshot(),
        lastRead: { ...state.lastRead, [item.client]: read },
        counters: {
          reads: c.reads + 1,
          staleReads: c.staleReads + (stale ? 1 : 0),
          nonMonotonicReads: c.nonMonotonicReads + (nonMonotonic ? 1 : 0),
          missedOwnWrites: c.missedOwnWrites + (missedOwnWrite ? 1 : 0),
          linearizabilityViolations: c.linearizabilityViolations + (breaksLinearizability ? 1 : 0),
          repairs: c.repairs + result.repaired.length,
        },
        phase: phaseNow(),
      };
      events.push({ at: item.at, kind: "read", read, state });
    }
  }

  const lastWriteAt = second.startAt;
  const convergedAt =
    events.find(
      (event) =>
        event.at >= lastWriteAt && event.state.phase === "converged" && event.kind !== "write",
    )?.at ?? lastApplyAt;
  return {
    params,
    overlapping: overlaps(params.readConsistency, params.writeConsistency, REPLICATION_FACTOR),
    writes,
    reads,
    events,
    initial: INITIAL_STATE,
    final: state,
    lastApplyAt,
    convergedAt,
    endsAt,
  };
}

/* ---------- Helpers for the stage ---------- */

/** State at time `ms`: the last event at or before it. */
export function stateAt(trace: Trace, ms: number): { state: SimState; index: number } {
  let index = -1;
  for (const [position, event] of trace.events.entries()) {
    if (event.at <= ms) index = position;
  }
  return { state: trace.events[index]?.state ?? trace.initial, index };
}

/** Replication messages that have left the coordinator but not reached their replica at `ms`. */
export function inFlightAt(trace: Trace, ms: number): readonly InFlight[] {
  return trace.writes.flatMap((write) =>
    write.applyAt
      .map((arrivesAt, k) => ({
        value: write.value,
        to: REPLICAS[k] ?? "r1",
        sentAt: write.startAt,
        arrivesAt,
      }))
      .filter((message) => message.sentAt <= ms && ms < message.arrivesAt),
  );
}

/** What each client has seen up to `ms`, for the plot: one series of reads per client. */
export function seriesUntil(trace: Trace, ms: number): Readonly<Record<ClientName, ReadRecord[]>> {
  const series: Record<ClientName, ReadRecord[]> = { writer: [], A: [], B: [] };
  for (const read of trace.reads) {
    if (read.at <= ms) series[read.client].push(read);
  }
  return series;
}

/** Every write and read consistency pair at one delay and read repair: the table under the stage. */
export function outcomeTable(
  replicationDelayMs = DEFAULT_PARAMS.replicationDelayMs,
  readRepair: ReadRepair = DEFAULT_PARAMS.readRepair,
): readonly {
  readonly writeConsistency: ConsistencyLevel;
  readonly readConsistency: ConsistencyLevel;
  readonly overlapping: boolean;
  readonly counters: Counters;
  readonly firstAckAt: number;
  readonly convergedAt: number;
}[] {
  return CONSISTENCY_LEVELS.flatMap((writeConsistency) =>
    CONSISTENCY_LEVELS.map((readConsistency) => {
      const trace = run({ writeConsistency, readConsistency, replicationDelayMs, readRepair });
      return {
        writeConsistency,
        readConsistency,
        overlapping: trace.overlapping,
        counters: trace.final.counters,
        firstAckAt: trace.writes[0]?.ackAt ?? 0,
        convergedAt: trace.convergedAt,
      };
    }),
  );
}

/** The scenario the catalog thumbnail replays: the same run at ONE/ONE and QUORUM/QUORUM. */
export const THUMBNAIL_SCENARIO = {
  lanes: [
    {
      writeConsistency: "ONE",
      readConsistency: "ONE",
      replicationDelayMs: 600,
      readRepair: "BLOCKING",
    },
    {
      writeConsistency: "QUORUM",
      readConsistency: "QUORUM",
      replicationDelayMs: 600,
      readRepair: "BLOCKING",
    },
  ],
  periodMs: 4_200,
  /** Shown when motion is reduced: both lanes have converged. */
  stillAtMs: 3_700,
} as const satisfies {
  lanes: readonly [Params, Params];
  periodMs: number;
  stillAtMs: number;
};
