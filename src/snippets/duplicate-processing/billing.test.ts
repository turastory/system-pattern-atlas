import { describe, expect, it } from "vitest";

import {
  ChargeLedger,
  idempotencyKeyFor,
  maxRecordsThatFit,
  pollBudgetFits,
} from "@/snippets/duplicate-processing/billing";

describe("pollBudgetFits", () => {
  it("fails when a full batch outlasts max.poll.interval.ms", () => {
    // The verified run: 3 records x 1000 ms against 2500 ms never committed.
    expect(
      pollBudgetFits({ maxPollRecords: 3, slowestRecordMs: 1000, maxPollIntervalMs: 2500 }),
    ).toBe(false);
    expect(
      pollBudgetFits({ maxPollRecords: 2, slowestRecordMs: 1000, maxPollIntervalMs: 2500 }),
    ).toBe(true);
  });

  it("treats a batch that ends exactly at the deadline as too slow", () => {
    expect(
      pollBudgetFits({ maxPollRecords: 3, slowestRecordMs: 1000, maxPollIntervalMs: 3000 }),
    ).toBe(false);
  });

  it("finds the largest max.poll.records that fits", () => {
    expect(maxRecordsThatFit(1000, 2500)).toBe(2);
    expect(maxRecordsThatFit(1000, 3000)).toBe(2);
    expect(maxRecordsThatFit(3000, 300_000)).toBe(99);
    expect(maxRecordsThatFit(10_000, 5000)).toBe(1);
  });
});

describe("ChargeLedger", () => {
  it("moves money on every request without a key", () => {
    const ledger = new ChargeLedger();
    expect([ledger.charge("o-1"), ledger.charge("o-1"), ledger.charge("o-2")]).toEqual([
      "charged",
      "charged",
      "charged",
    ]);
    expect(ledger.timesCharged("o-1")).toBe(2);
    expect(ledger.duplicateCharges()).toBe(1);
  });

  it("replays a request whose key it has seen", () => {
    const ledger = new ChargeLedger();
    const key = idempotencyKeyFor({ key: "o-1" });
    expect(ledger.charge("o-1", key)).toBe("charged");
    expect(ledger.charge("o-1", key)).toBe("replayed");
    expect(ledger.timesCharged("o-1")).toBe(1);
    expect(ledger.duplicateCharges()).toBe(0);
  });

  it("derives the key from the order, so any redelivery of it carries the same key", () => {
    expect(idempotencyKeyFor({ key: "o-7" })).toBe("charge:o-7");
  });
});
