/*
 * Kafka's partitioner for keyed records, so a reader can see where a key goes before producing.
 * The Java producer (kafka-clients 4.1, BuiltInPartitioner.partitionForKey) hashes the serialized
 * key with murmur2 and takes it modulo the partition count:
 *   Utils.toPositive(Utils.murmur2(serializedKey)) % numPartitions
 * Same key, same partition count: same partition, so the records of one key keep their order.
 * Change the partition count and many keys move. Clients that hash differently (librdkafka's
 * default consistent_random uses CRC32) send the same key elsewhere.
 */

const SEED = 0x9747b28c;
const M = 0x5bd1e995;

/** Kafka's Utils.murmur2: 32-bit MurmurHash2 with Kafka's seed, as a signed 32-bit integer. */
export function murmur2(data: Uint8Array): number {
  const length = data.length;
  let h = SEED ^ length;
  const tail = length & ~3;
  for (let i = 0; i < tail; i += 4) {
    let k =
      (data[i]! & 0xff) |
      ((data[i + 1]! & 0xff) << 8) |
      ((data[i + 2]! & 0xff) << 16) |
      ((data[i + 3]! & 0xff) << 24);
    k = Math.imul(k, M);
    k ^= k >>> 24;
    k = Math.imul(k, M);
    h = Math.imul(h, M);
    h ^= k;
  }
  const rest = length % 4;
  if (rest >= 3) h ^= (data[tail + 2]! & 0xff) << 16;
  if (rest >= 2) h ^= (data[tail + 1]! & 0xff) << 8;
  if (rest >= 1) {
    h ^= data[tail]! & 0xff;
    h = Math.imul(h, M);
  }
  h ^= h >>> 13;
  h = Math.imul(h, M);
  h ^= h >>> 15;
  return h | 0;
}

/** The partition the Java producer picks for a string key (StringSerializer writes UTF-8). */
export function partitionForKey(key: string, numPartitions: number): number {
  if (!Number.isInteger(numPartitions) || numPartitions < 1)
    throw new RangeError(`numPartitions must be a positive integer, got ${numPartitions}`);
  const positive = murmur2(new TextEncoder().encode(key)) & 0x7fffffff;
  return positive % numPartitions;
}

/** A change to one entity, numbered by its producer: seq 1, 2, 3... per key. */
export interface KeyedEvent {
  readonly key: string;
  readonly seq: number;
}

/**
 * What a consumer does with each event when it must apply a key's events in order: apply the
 * next one, skip one it already applied (a redelivery), or hold one that came early because an
 * earlier event of the same key is still elsewhere (another partition, a retried batch).
 */
export type Verdict = "apply" | "duplicate" | "early";

/** Tracks the last applied seq per key. Pure: returns the new map instead of changing it. */
export function admit(
  applied: ReadonlyMap<string, number>,
  event: KeyedEvent,
): { readonly verdict: Verdict; readonly applied: ReadonlyMap<string, number> } {
  const last = applied.get(event.key) ?? 0;
  if (event.seq <= last) return { verdict: "duplicate", applied };
  if (event.seq > last + 1) return { verdict: "early", applied };
  return { verdict: "apply", applied: new Map(applied).set(event.key, event.seq) };
}
