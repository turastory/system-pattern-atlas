/**
 * Two small functions and the properties that check them.
 *
 * - encode/decode: run-length encoding for strings of letters ("aaab" is "3a1b"). The property is
 *   a roundtrip: decode(encode(text)) gives text back for every text.
 * - splitCents: splits an amount in cents into n shares. The properties are invariants: the shares
 *   add up to the amount and differ by at most one cent.
 *
 * The predicates take plain values, so any runner can drive them. With fast-check:
 *   fc.assert(fc.property(fc.array(run).map(fromRuns), roundtrips))
 * where `run` is fc.record({ char: fc.constantFrom("a", "b", "c"), count: fc.integer({ min: 1, max: 20 }) }).
 */

/** "aaab" becomes "3a1b". Only letters are allowed: a digit in the text would be read as a count. */
export function encode(text: string): string {
  if (!/^[a-z]*$/.test(text))
    throw new RangeError(`encode: letters a-z only, got ${JSON.stringify(text)}`);
  let out = "";
  for (let i = 0; i < text.length;) {
    let j = i;
    while (j < text.length && text[j] === text[i]) j += 1;
    out += `${j - i}${text[i]}`;
    i = j;
  }
  return out;
}

/** "3a1b" becomes "aaab". A count can have more than one digit ("12a"). */
export function decode(encoded: string): string {
  let out = "";
  for (const [, count, char] of encoded.matchAll(/(\d+)([a-z])/g))
    out += char!.repeat(Number(count));
  return out;
}

export const roundtrips = (text: string): boolean => decode(encode(text)) === text;

/** Builds a text from runs, so a generator can produce long runs of one letter on purpose. */
export function fromRuns(
  runs: readonly { readonly char: string; readonly count: number }[],
): string {
  return runs.map((run) => run.char.repeat(run.count)).join("");
}

/** Splits totalCents into n shares; the first totalCents % n shares get the extra cent. */
export function splitCents(totalCents: number, n: number): number[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0)
    throw new RangeError("splitCents: totalCents");
  if (!Number.isSafeInteger(n) || n < 1) throw new RangeError("splitCents: n");
  const base = Math.floor(totalCents / n);
  const extra = totalCents % n;
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
}

/** The invariants: n shares, they add up to the amount, and no two differ by more than one cent. */
export function splitHolds(totalCents: number, n: number): boolean {
  const shares = splitCents(totalCents, n);
  const sum = shares.reduce((a, b) => a + b, 0);
  return (
    shares.length === n && sum === totalCents && Math.max(...shares) - Math.min(...shares) <= 1
  );
}
