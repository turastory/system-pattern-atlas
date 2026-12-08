// Picks a read replica. The random source is a parameter, so a test can pin both ends of
// [0, 1) instead of hoping a random draw hits them. The flaky version in the lab multiplied by
// replicas.length + 1 and returned undefined 1 time in 21; with `retry: 2` its test passed.
export function pickReplica<T>(
  replicas: readonly T[],
  random: () => number = Math.random,
): T | undefined {
  return replicas[Math.floor(random() * replicas.length)];
}

/** mulberry32: a small seeded generator, so a test that wants many draws repeats them exactly. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
