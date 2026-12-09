/**
 * Hyrum's law in two pieces of code, the same model the recorded runs on this page use.
 *
 * `expectedDepended` is a model, not data: if each of N users independently depends on an
 * undocumented behaviour with probability p, the chance that somebody depends on it is
 * 1 - (1 - p)^N. Summed over behaviours, it is how many of them a change can no longer touch
 * freely. It grows toward all of them as N grows, however small each p is.
 *
 * `unordered` is the defence Go 1 used for map iteration: a result whose order is not promised
 * comes back in a different order every time, so a caller that depends on one order breaks in
 * its own tests early instead of in production after a library change. `NotFoundError` gives
 * callers the id as a field, so nobody has to parse the message to get it.
 */
export function expectedDepended(
  probabilities: readonly number[],
  users: number,
): { readonly mean: number; readonly sd: number } {
  let mean = 0;
  let variance = 0;
  for (const p of probabilities) {
    const q = 1 - (1 - p) ** users;
    mean += q;
    variance += q * (1 - q);
  }
  return { mean, sd: Math.sqrt(variance) };
}

/** Probabilities from `high` down to `low`, evenly spaced on a log scale. */
export function logSpaced(count: number, high: number, low: number): number[] {
  const steps = Math.log10(high / low);
  return Array.from({ length: count }, (_, i) => high / 10 ** ((steps * i) / (count - 1)));
}

/** A copy of `items` in a fresh random order (Fisher-Yates); `random` returns [0, 1). */
export function unordered<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** Thrown when an item is missing. Read `code` and `id`; the message may change. */
export class NotFoundError extends Error {
  readonly code = "NOT_FOUND";
  constructor(readonly id: number) {
    super(`inventory: item ${id}: not found`);
    this.name = "NotFoundError";
  }
}
