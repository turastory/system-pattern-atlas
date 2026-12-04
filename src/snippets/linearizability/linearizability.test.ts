import { describe, expect, it } from "vitest";

import {
  checkLinearizable,
  staleReads,
  type Operation,
} from "@/snippets/linearizability/linearizability";

const write = (value: number, invokedAt: number, respondedAt: number): Operation => ({
  kind: "write",
  value,
  invokedAt,
  respondedAt,
});
const read = (value: number, invokedAt: number, respondedAt: number): Operation => ({
  kind: "read",
  value,
  invokedAt,
  respondedAt,
});

describe("checkLinearizable", () => {
  it("lets a read that overlaps a write return the old or the new value", () => {
    expect(checkLinearizable([write(1, 0, 10), read(0, 2, 5)], 0).linearizable).toBe(true);
    expect(checkLinearizable([write(1, 0, 10), read(1, 2, 5)], 0).linearizable).toBe(true);
  });

  it("rejects a read that starts after the write finished and returns the old value", () => {
    // The PostgreSQL replica run: the commit returned at 14.34 ms, the replica read began then.
    const history = [write(1, 0, 14.34), read(0, 14.34 + 0.01, 15.56)];
    expect(checkLinearizable(history, 0)).toEqual({ linearizable: false });
    expect(staleReads(history, 0)).toEqual([1]);
  });

  it("rejects new then old: once a read saw 1, a later read cannot see 0", () => {
    const history = [write(1, 0, 100), read(1, 10, 20), read(0, 30, 40)];
    expect(checkLinearizable(history, 0).linearizable).toBe(false);
    // Neither read starts after the write finished, so neither is stale on its own.
    expect(staleReads(history, 0)).toEqual([]);
  });

  it("returns an order that respects real time", () => {
    const history = [
      read(0, 0, 3),
      write(1, 1, 8),
      read(1, 4, 6),
      write(2, 9, 12),
      read(2, 13, 14),
    ];
    const verdict = checkLinearizable(history, 0);
    expect(verdict).toEqual({ linearizable: true, order: [0, 1, 2, 3, 4] });
  });

  it("handles two concurrent writes in either order", () => {
    const history = [write(1, 0, 10), write(2, 0, 10), read(1, 11, 12)];
    expect(checkLinearizable(history, 0)).toEqual({ linearizable: true, order: [1, 0, 2] });
  });

  it("refuses histories too long for the exhaustive search", () => {
    const long = Array.from({ length: 31 }, (_, index) => write(index, index, index + 1));
    expect(() => checkLinearizable(long, 0)).toThrow(/up to 30/);
  });
});
