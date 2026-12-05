import { describe, expect, it } from "vitest";

import {
  failuresTolerated,
  majority,
  overlaps,
  QuorumRegister,
  Unavailable,
} from "@/snippets/quorum/quorum";

describe("quorum arithmetic", () => {
  it("matches the etcd FAQ table of majority and failure tolerance", () => {
    const sizes = [1, 2, 3, 4, 5, 6, 7];
    expect(sizes.map(majority)).toEqual([1, 2, 2, 3, 3, 4, 4]);
    expect(sizes.map(failuresTolerated)).toEqual([0, 0, 1, 1, 2, 2, 3]);
    expect(() => majority(0)).toThrow(RangeError);
  });

  it("says whether read and write sets must meet", () => {
    expect(overlaps(3, 2, 2)).toBe(true);
    expect(overlaps(3, 2, 1)).toBe(false);
    expect(overlaps(3, 3, 1)).toBe(true);
  });
});

describe("QuorumRegister", () => {
  // The recorded Cassandra run: RF 3, v1 at ALL, c3 down, v2 at QUORUM, c3 back.
  function overlapRun() {
    const reg = new QuorumRegister<string>(3);
    reg.write("v1", 3);
    reg.setUp(2, false);
    expect(reg.write("v2", 2)).toEqual([0, 1]);
    reg.setUp(2, true);
    return reg;
  }

  it("reads an old value when the read set misses the write set", () => {
    const reg = overlapRun();
    reg.setUp(0, false);
    reg.setUp(1, false);
    expect(reg.read(1)).toBe("v1");
    expect(() => reg.read(2)).toThrow(Unavailable);
  });

  it("reads the latest value when read and write sets overlap", () => {
    const reg = overlapRun();
    reg.setUp(1, false);
    expect(reg.read(2, [2])).toBe("v2");
  });

  it("refuses a level that needs more live replicas than there are", () => {
    const reg = new QuorumRegister<string>(3);
    reg.setUp(2, false);
    expect(() => reg.write("x", 3)).toThrow(/required 3, alive 2/);
    reg.setUp(1, false);
    expect(reg.write("x", 1)).toEqual([0]);
    expect(() => reg.write("x", 2)).toThrow(Unavailable);
  });
});
