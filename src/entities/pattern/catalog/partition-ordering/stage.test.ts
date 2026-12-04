import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  runScenario,
  snapshotAt,
} from "@/entities/pattern/catalog/partition-ordering/simulation";
import {
  earlyLabels,
  partitionCells,
  processedCells,
  slotsFor,
} from "@/entities/pattern/catalog/partition-ordering/stage";

describe("partition ordering stage", () => {
  const trace = runScenario({ ...DEFAULT_PARAMS, keying: "none" });

  it("marks processed cells grey, early ones red, waiting ones white", () => {
    const snap = snapshotAt(trace, trace.endsAt);
    const early = earlyLabels(trace);
    const cells = partitionCells(snap.logs[2] ?? [], 2, early);
    expect(cells.map((cell) => cell.tone)).toEqual(["on", "fail", "idle", "idle"]);
    expect(processedCells(snap.processed).filter((cell) => cell.tone === "fail")).toHaveLength(3);
  });

  it("sizes the strips for the fullest partition", () => {
    expect(slotsFor(runScenario(DEFAULT_PARAMS))).toBe(6);
    expect(slotsFor(runScenario({ ...DEFAULT_PARAMS, partitions: 1 }))).toBe(12);
  });
});
