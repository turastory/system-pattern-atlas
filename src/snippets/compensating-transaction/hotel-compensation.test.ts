import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/compensating-transaction/hotel-compensation.sql?raw";

/*
 * research/verify/compensating-transaction/run.sh loads this file into postgres:17.12 and records
 * what book_room and cancel_room did, alone and racing each other, in results.tsv (copied to
 * evidence/). This test reads that record, so the comments in the file stay true to it.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/compensating-transaction/results.tsv");
const rows = readFileSync(RESULTS, "utf8")
  .trimEnd()
  .split("\n")
  .slice(1)
  .map((line) => line.split("\t") as [string, string, string?]);
const value = (scenario: string, item: string) =>
  rows.find(([s, i]) => s === scenario && i === item)?.[2] ?? "";

describe("hotel-compensation.sql on PostgreSQL 17", () => {
  it("was recorded on postgres:17", () => {
    expect(value("env", "image")).toMatch(/^postgres:17\./);
  });

  it("refunds once, minus the 10% fee, however often the cancellation is retried", () => {
    expect(value("cancel-once", "cancel-again")).toBe("CANCELLED");
    expect(value("cancel-once", "row")).toBe("CANCELLED:100");
    expect(value("cancel-once", "refunds")).toBe("90");
    expect(sql).toContain("price - price / 10");
  });

  it("cancels a booking that never happened as a no-op, and refuses the late booking", () => {
    expect(value("cancel-first", "cancel")).toBe("CANCELLED");
    expect(value("cancel-first", "late-book")).toBe("CANCELLED");
    expect(value("cancel-first", "refunds")).toBe("");
  });

  it("serializes a booking and its cancellation on the trip's row", () => {
    expect(value("race-book-first", "first")).toBe("BOOKED");
    expect(value("race-book-first", "refunds")).toBe("90");
    expect(value("race-cancel-first", "second")).toBe("CANCELLED");
    expect(value("race-cancel-first", "refunds")).toBe("");
    for (const race of ["race-book-first", "race-cancel-first"])
      expect(Number(value(race, "second-waited-ms"))).toBeGreaterThan(1_000);
  });

  it("keeps the booking on record instead of deleting it", () => {
    expect(sql).not.toMatch(/\bDELETE\b/);
    expect(sql).toContain("ON CONFLICT (trip_id) DO NOTHING");
  });
});
