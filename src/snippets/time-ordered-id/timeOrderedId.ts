/**
 * UUIDv7 and UUIDv4 as defined in RFC 9562. https://www.rfc-editor.org/rfc/rfc9562.html
 *
 * UUIDv7 puts the Unix time in milliseconds in its first 48 bits, so ids made later sort later
 * as raw bytes or as lowercase text. The remaining bits are random, apart from the version and
 * variant. Two ids made in the same millisecond therefore sort in random order.
 * `UuidV7Generator` fixes that within one generator with the RFC's Method 1 (section 6.2): the
 * 12-bit rand_a field becomes a counter that starts from a random value with its top bit clear
 * and goes up by one per id within a millisecond. When it overflows, the generator moves its
 * timestamp one millisecond ahead of the clock. Ids from different generators are only as well
 * ordered as their clocks agree.
 *
 * Inject `now` and `randomBytes` to make runs repeatable; the simulation on the page does.
 */

export interface IdSource {
  /** Unix time in milliseconds. */
  readonly now: () => number;
  /** `length` random bytes. */
  readonly randomBytes: (length: number) => Uint8Array;
}

export const systemSource: IdSource = {
  now: () => Date.now(),
  randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
};

function format(bytes: Uint8Array): string {
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Version (4 bits at octet 6) and variant 0b10 (octet 8). */
function stamp(bytes: Uint8Array, version: number): string {
  bytes[6] = (bytes[6]! & 0x0f) | (version << 4);
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  return format(bytes);
}

/** A random UUID (version 4). */
export function uuidv4(source: IdSource = systemSource): string {
  return stamp(source.randomBytes(16), 4);
}

function v7(ms: number, randA: number, random: Uint8Array): string {
  const bytes = new Uint8Array(16);
  bytes.set(random.subarray(0, 8), 8);
  for (let i = 5, value = ms; i >= 0; i--, value = Math.floor(value / 256)) bytes[i] = value % 256;
  bytes[6] = (randA >> 8) & 0x0f;
  bytes[7] = randA & 0xff;
  return stamp(bytes, 7);
}

/** A UUIDv7 with random rand_a: ordered by millisecond, random within one. */
export function uuidv7(source: IdSource = systemSource): string {
  const random = source.randomBytes(10);
  return v7(source.now(), ((random[8]! << 8) | random[9]!) & 0x0fff, random);
}

/** Makes UUIDv7s that never go backwards from this generator, even within one millisecond. */
export class UuidV7Generator {
  private lastMs = -1;
  private counter = 0;

  constructor(private readonly source: IdSource = systemSource) {}

  next(): string {
    const random = this.source.randomBytes(10);
    const seed = ((random[8]! << 8) | random[9]!) & 0x07ff;
    const now = this.source.now();
    if (now > this.lastMs) {
      this.lastMs = now;
      this.counter = seed;
    } else if (this.counter < 0x0fff) {
      this.counter += 1;
    } else {
      this.lastMs += 1;
      this.counter = seed;
    }
    return v7(this.lastMs, this.counter, random);
  }
}

/** The millisecond timestamp in a UUIDv7's first 48 bits. */
export function timestampOf(id: string): number {
  return Number.parseInt(id.replace(/-/g, "").slice(0, 12), 16);
}
