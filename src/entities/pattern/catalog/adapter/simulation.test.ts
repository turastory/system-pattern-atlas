import { describe, expect, it } from "vitest";

import { overheadNs, summaryOf, swapCells } from "@/entities/pattern/catalog/adapter/simulation";

describe("adapter scenes", () => {
  it("changes every checkout file when checkout calls the SDK directly", () => {
    expect(summaryOf("direct")).toEqual({ files: 5, checkout: 5, added: 26, removed: 23 });
  });

  it("changes only the payments package behind the adapter", () => {
    expect(summaryOf("adapted")).toEqual({ files: 3, checkout: 0, added: 31, removed: 35 });
  });

  it("pins the thumbnail rows", () => {
    expect(swapCells("direct").map((cell) => cell.added)).toEqual([7, 7, 7, 3, 2]);
    expect(
      swapCells("adapted").map((cell) => `${cell.part}:${cell.added}-${cell.removed}`),
    ).toEqual([
      "checkout:0-0",
      "checkout:0-0",
      "checkout:0-0",
      "checkout:0-0",
      "payments:0-33",
      "payments:2-2",
      "payments:29-0",
    ]);
  });

  it("reads the overhead from the benchmark medians", () => {
    expect(overheadNs("noop")).toBe(0.5);
    expect(overheadNs("charge")).toBe(2.23);
  });
});
