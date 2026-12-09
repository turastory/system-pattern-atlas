/**
 * The "end-to-end check and retry" of Saltzer, Reed and Clark (1984) for a careful file transfer:
 * the receiving application reads the stored copy back, hashes it and sends the hash to the
 * sender, and only matching hashes commit the transfer. Checks inside the network (a CRC on every
 * hop) still help, but only by making retries rarer: they cannot see a byte that a gateway or a
 * host corrupts between two checks.
 */

/** File bytes backed by an ArrayBuffer, as Web Crypto takes them. */
export type Bytes = Uint8Array<ArrayBuffer>;

/** The end-to-end checksum: SHA-256 of the whole file, as hex (Web Crypto, browsers and Node). */
export async function digest(data: Bytes): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Moves the file to the other end and resolves to the digest of the copy the receiver stored and
 * read back. A rejection means no answer (a crash or a lost acknowledgement); the sender retries.
 */
export type Send = (file: Bytes) => Promise<string>;

/** Repeats `send` until the receiver's digest matches, up to maxAttempts; resolves to attempts. */
export async function sendVerified(file: Bytes, send: Send, maxAttempts: number): Promise<number> {
  const want = await digest(file);
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const got = await send(file).catch(() => null);
    if (got === want) return attempt;
  }
  throw new Error("end-to-end check failed on every attempt");
}

/**
 * Mean whole-file attempts when each of `units` independent steps (packet hops, buffer copies)
 * breaks the file with probability p: attempts are geometric with success (1 - p)^units, so the
 * cost of retrying whole files grows exponentially with their length.
 */
export const expectedAttempts = (units: number, p: number): number => 1 / (1 - p) ** units;
