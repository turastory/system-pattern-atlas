import {
  admit,
  partitionForKey,
  type KeyedEvent,
  type Verdict,
} from "@/snippets/partition-ordering/partitioner";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: a producer sends events 1 to 3 for keys A, D, F and N, round-robin, to a topic with 3
 *   partitions; one consumer per partition, c0 slower than the others.
 * - Event: without a key, each event goes to whichever partition the producer is filling, so
 *   one key's events sit in different partitions. With the key, Kafka's murmur2 hash sends each
 *   key to one partition (A to 1, D and N to 0, F to 2, as recorded on Kafka 4.1.1).
 * - Notice: without the key, the slow c0 leaves earlier events behind and later ones of the same
 *   key are processed first (red). With the key, every key is processed in order.
 */

/**
 * Per-partition ordering model: one producer, a topic with a few partitions, one consumer per
 * partition (a consumer group with as many members as partitions). Keys go through
 * `partitionForKey` from the TypeScript example, so the partition of every key matches the run
 * recorded on Kafka 4.1.1. The consumers judge each event with `admit` from the same file.
 *
 * Rules the model follows:
 * - The producer sends one record every `emitMs`; it reaches its partition FLY_MS later and is
 *   appended there.
 * - "key": partition = murmur2(key) % partitions. "none": the producer fills one partition with
 *   STICKY_RECORDS records, then moves to the next one (a simplified sticky partitioner).
 * - Each consumer processes its partition's records one at a time in offset order, taking
 *   `processMs[partition]` per record.
 * - `failedSend`: the first send of that record fails and is resent RETRY_MS after it would have
 *   arrived. Without idempotence, later records to the same partition are appended in the
 *   meantime (they overtake it). With idempotence, the broker rejects them until the failed one
 *   is in, and the producer resends them in order right behind it.
 * - `growTo`: from record `growAt` on, the topic has that many partitions. Records already
 *   written stay where they are.
 * - A processed event is "early" when an earlier event of its key has not been processed yet.
 */

export type Keying = "key" | "none";

export interface SimulationParams {
  readonly keying: Keying;
  readonly partitions: number;
  /** Processing time per record for each partition's consumer. */
  readonly processMs: readonly number[];
  readonly emitMs: number;
  readonly workload: readonly KeyedEvent[];
  /** Index in `workload` of a record whose first send fails. */
  readonly failedSend?: number;
  /** enable.idempotence: the broker keeps each partition in send order. */
  readonly isIdempotent: boolean;
  /** Index in `workload` from which the topic has `growTo` partitions. */
  readonly growAt?: number;
  readonly growTo?: number;
}

/** The parameter names the stage labels with (producer.properties). */
export const CONFIG_NAMES = {
  isIdempotent: "enable.idempotence",
} as const satisfies Partial<Record<keyof SimulationParams, string>>;

export const FLY_MS = 250;
export const RETRY_MS = 900;
export const STICKY_RECORDS = 2;

/** Events 1 to 3 for keys A, D, F and N, round-robin: the run in research/verify. */
export const ROUND_ROBIN: readonly KeyedEvent[] = [1, 2, 3].flatMap((seq) =>
  ["A", "D", "F", "N"].map((key) => ({ key, seq })),
);

export const DEFAULT_PARAMS: SimulationParams = {
  keying: "key",
  partitions: 3,
  processMs: [700, 350, 350, 350],
  emitMs: 150,
  workload: ROUND_ROBIN,
  isIdempotent: true,
};

export interface Sent {
  /** Index in the workload. */
  readonly index: number;
  readonly event: KeyedEvent;
  readonly partition: number;
  readonly sentAt: number;
  readonly arrivesAt: number;
  /** This send failed (the record is sent again later). */
  readonly failed: boolean;
  /** Rejected by the broker because an earlier record of the partition is missing. */
  readonly rejected: boolean;
}

export interface Appended {
  readonly index: number;
  readonly event: KeyedEvent;
  readonly partition: number;
  readonly offset: number;
  readonly at: number;
}

export interface Processed {
  readonly event: KeyedEvent;
  readonly partition: number;
  readonly offset: number;
  readonly startAt: number;
  readonly at: number;
  readonly verdict: Verdict;
}

export interface Trace {
  readonly params: SimulationParams;
  readonly sends: readonly Sent[];
  readonly appended: readonly Appended[];
  readonly processed: readonly Processed[];
  /** Partitions at the end (after any growth). */
  readonly partitions: number;
  readonly endsAt: number;
}

function partitionOf(params: SimulationParams, index: number, event: KeyedEvent): number {
  const count =
    params.growAt !== undefined && params.growTo !== undefined && index >= params.growAt
      ? params.growTo
      : params.partitions;
  if (params.keying === "key") return partitionForKey(event.key, count);
  return Math.floor(index / STICKY_RECORDS) % count;
}

/** Runs the scenario. Pure: the same params give the same trace. */
export function runScenario(params: SimulationParams): Trace {
  const sends: Sent[] = [];
  /** Arrivals that append, before ordering: [time, index, partition]. */
  const arrivals: { at: number; index: number; partition: number }[] = [];

  const planned = params.workload.map((event, index) => {
    const sentAt = index * params.emitMs;
    return { event, index, sentAt, partition: partitionOf(params, index, event) };
  });

  // The failed record lands RETRY_MS after its first arrival.
  const failed = params.failedSend;
  const failedArrival = failed === undefined ? undefined : planned[failed];
  const retryLandsAt =
    failedArrival === undefined ? Infinity : failedArrival.sentAt + FLY_MS + RETRY_MS;

  for (const item of planned) {
    const arrivesAt = item.sentAt + FLY_MS;
    if (item.index === failed) {
      sends.push({ ...item, arrivesAt, failed: true, rejected: false });
      sends.push({
        ...item,
        sentAt: retryLandsAt - FLY_MS,
        arrivesAt: retryLandsAt,
        failed: false,
        rejected: false,
      });
      arrivals.push({ at: retryLandsAt, index: item.index, partition: item.partition });
      continue;
    }
    const blocked =
      params.isIdempotent &&
      failedArrival !== undefined &&
      item.index > failedArrival.index &&
      item.partition === failedArrival.partition &&
      arrivesAt < retryLandsAt;
    if (blocked) {
      // The broker refuses it out of sequence; it goes again right behind the retried record.
      sends.push({ ...item, arrivesAt, failed: false, rejected: true });
      const again = retryLandsAt + (item.index - failedArrival.index);
      sends.push({
        ...item,
        sentAt: again - FLY_MS,
        arrivesAt: again,
        failed: false,
        rejected: false,
      });
      arrivals.push({ at: again, index: item.index, partition: item.partition });
      continue;
    }
    sends.push({ ...item, arrivesAt, failed: false, rejected: false });
    arrivals.push({ at: arrivesAt, index: item.index, partition: item.partition });
  }

  const ordered = arrivals.toSorted((a, b) => a.at - b.at || a.index - b.index);
  const offsets = new Map<number, number>();
  const appended: Appended[] = ordered.map(({ at, index, partition }) => {
    const offset = offsets.get(partition) ?? 0;
    offsets.set(partition, offset + 1);
    const event = params.workload[index];
    if (!event) throw new Error(`no event ${index}`);
    return { index, event, partition, offset, at };
  });

  // Each consumer works through its partition in offset order.
  const finished: Omit<Processed, "verdict">[] = [];
  const partitions = Math.max(params.partitions, params.growTo ?? 0);
  for (let partition = 0; partition < partitions; partition += 1) {
    const per = params.processMs[partition] ?? params.processMs.at(-1) ?? 400;
    let free = 0;
    for (const record of appended.filter((r) => r.partition === partition)) {
      const startAt = Math.max(free, record.at);
      free = startAt + per;
      finished.push({ event: record.event, partition, offset: record.offset, startAt, at: free });
    }
  }

  // The consumers apply what they get, and `admit` says whether it came in order. An early event
  // waits in `ahead` until the events before it are in, so `applied` stays the highest seq with
  // nothing missing before it.
  let applied: ReadonlyMap<string, number> = new Map();
  const ahead = new Set<string>();
  const processed: Processed[] = finished
    .toSorted((a, b) => a.at - b.at || a.partition - b.partition)
    .map((item) => {
      const result = admit(applied, item.event);
      if (result.verdict === "early") ahead.add(`${item.event.key}:${item.event.seq}`);
      applied = result.applied;
      for (let seq = (applied.get(item.event.key) ?? 0) + 1; ; seq += 1) {
        const id = `${item.event.key}:${seq}`;
        if (!ahead.has(id)) break;
        ahead.delete(id);
        applied = new Map(applied).set(item.event.key, seq);
      }
      return { ...item, verdict: result.verdict };
    });

  return {
    params,
    sends,
    appended,
    processed,
    partitions,
    endsAt: Math.max(
      processed.at(-1)?.at ?? 0,
      sends.reduce((latest, send) => Math.max(latest, send.arrivesAt), 0),
    ),
  };
}

/** Events processed before an earlier event of their key. */
export function outOfOrder(trace: Trace): readonly Processed[] {
  return trace.processed.filter((item) => item.verdict === "early");
}

/** For each key, the partitions its events were written to, in order of first use. */
export function partitionsByKey(trace: Trace): ReadonlyMap<string, readonly number[]> {
  const result = new Map<string, number[]>();
  for (const record of trace.appended) {
    const list = result.get(record.event.key) ?? [];
    if (!list.includes(record.partition)) list.push(record.partition);
    result.set(record.event.key, list);
  }
  return result;
}

export interface Snapshot {
  /** Records in each partition at time t, by offset. */
  readonly logs: readonly (readonly Appended[])[];
  /** How many records each consumer has finished. */
  readonly done: readonly number[];
  /** The record each consumer is working on, if any. */
  readonly working: readonly (Processed | undefined)[];
  readonly processed: readonly Processed[];
  /** Sends in flight at t. */
  readonly flying: readonly (Sent & { readonly t: number })[];
  /** Partitions the topic has at t. */
  readonly partitions: number;
}

export function snapshotAt(trace: Trace, time: number): Snapshot {
  const count = trace.partitions;
  const logs = Array.from({ length: count }, (_, partition) =>
    trace.appended.filter((r) => r.partition === partition && r.at <= time),
  );
  const processed = trace.processed.filter((item) => item.at <= time);
  const done = logs.map(
    (_, partition) => processed.filter((p) => p.partition === partition).length,
  );
  const working = logs.map((_, partition) =>
    trace.processed.find((p) => p.partition === partition && p.startAt <= time && p.at > time),
  );
  // A failed send stays on screen, dropped half way, until the record is sent again.
  const until = (send: Sent) =>
    send.failed
      ? (trace.sends.find((other) => other.index === send.index && !other.failed)?.sentAt ??
        send.arrivesAt)
      : send.arrivesAt;
  const flying = trace.sends
    .filter((send) => send.sentAt <= time && time < until(send))
    .map((send) => ({
      ...send,
      t: Math.min(1, (time - send.sentAt) / (send.arrivesAt - send.sentAt)),
    }));
  const { growAt, growTo } = trace.params;
  const grownAt =
    growAt === undefined ? Infinity : (trace.sends.find((s) => s.index === growAt)?.sentAt ?? 0);
  return {
    logs,
    done,
    working,
    processed,
    flying,
    partitions: growTo !== undefined && time >= grownAt ? growTo : trace.params.partitions,
  };
}

/** The scenario the catalog thumbnail replays: the same events without and with a key. */
export const THUMBNAIL_SCENARIO = {
  none: { ...DEFAULT_PARAMS, keying: "none" },
  keyed: DEFAULT_PARAMS,
  periodMs: 7_000,
  stillAtMs: 6_000,
} as const satisfies {
  none: SimulationParams;
  keyed: SimulationParams;
  periodMs: number;
  stillAtMs: number;
};
