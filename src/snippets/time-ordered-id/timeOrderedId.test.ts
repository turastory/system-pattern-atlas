import { describe, expect, it } from "vitest";

import {
  timestampOf,
  uuidv4,
  uuidv7,
  UuidV7Generator,
  type IdSource,
} from "@/snippets/time-ordered-id/timeOrderedId";

/** A clock that reads `time.now` and random bytes from a fixed counter. */
function fake(start: number) {
  const time = { now: start };
  let next = 0;
  const source: IdSource = {
    now: () => time.now,
    randomBytes: (length) => Uint8Array.from({ length }, () => (next = (next * 73 + 41) % 256)),
  };
  return { time, source };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-([0-9a-f])[0-9a-f]{3}-([89ab])[0-9a-f]{3}-[0-9a-f]{12}$/;

describe("time-ordered ids", () => {
  it("sets the version and variant bits", () => {
    const { source } = fake(1_733_000_000_000);
    expect(UUID.exec(uuidv7(source))?.[1]).toBe("7");
    expect(UUID.exec(uuidv4(source))?.[1]).toBe("4");
    expect(UUID.test(new UuidV7Generator(source).next())).toBe(true);
  });

  it("puts the millisecond timestamp in the first 48 bits", () => {
    const { source } = fake(1_733_000_000_123);
    const id = uuidv7(source);
    expect(timestampOf(id)).toBe(1_733_000_000_123);
    expect(id.startsWith("0193")).toBe(true);
  });

  it("sorts ids from later milliseconds after earlier ones, as text", () => {
    const { time, source } = fake(1_733_000_000_000);
    const ids = [0, 1, 2, 3].map((step) => {
      time.now = 1_733_000_000_000 + step;
      return uuidv7(source);
    });
    expect([...ids].sort()).toEqual(ids);
  });

  it("keeps one generator's ids in order within one millisecond", () => {
    const { source } = fake(1_733_000_000_000);
    const generator = new UuidV7Generator(source);
    const ids = Array.from({ length: 50 }, () => generator.next());
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(50);
  });

  it("moves its timestamp ahead when the counter runs out, and never back", () => {
    const { time, source } = fake(1_733_000_000_000);
    const generator = new UuidV7Generator(source);
    const ids = Array.from({ length: 5_000 }, () => generator.next());
    expect([...ids].sort()).toEqual(ids);
    expect(timestampOf(ids.at(-1)!)).toBeGreaterThan(1_733_000_000_000);
    time.now = 1_732_999_999_000;
    const after = generator.next();
    expect(after > ids.at(-1)!).toBe(true);
  });
});
