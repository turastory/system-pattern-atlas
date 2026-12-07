import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/abstract-factory/recordedRuns";
import {
  failedCount,
  jobFailed,
  orderedDiffs,
  summaryOf,
} from "@/entities/pattern/catalog/abstract-factory/simulation";

describe("abstract-factory scenes", () => {
  it("fails host b's jobs only in the mixed run that failed", () => {
    for (const run of [...RECORDED.mixrun.perproduct, ...RECORDED.mixrun.factory])
      expect(failedCount(run), run.config).toBe(run.failed);
    const mixed = RECORDED.mixrun.perproduct[2];
    expect(mixed && [0, 1, 2, 3].map((index) => jobFailed(mixed, index))).toEqual([
      false,
      true,
      false,
      true,
    ]);
  });

  it("changes one existing file to add a family either way", () => {
    expect(summaryOf("perproduct", "family")).toEqual({
      files: 3,
      created: 2,
      modified: 1,
      factories: 0,
    });
    expect(summaryOf("factory", "family")).toEqual({
      files: 4,
      created: 3,
      modified: 1,
      factories: 0,
    });
  });

  it("changes every concrete factory to add a product kind", () => {
    expect(summaryOf("factory", "kind")).toEqual({
      files: 10,
      created: 3,
      modified: 7,
      factories: 3,
    });
    expect(summaryOf("perproduct", "kind")).toEqual({
      files: 12,
      created: 3,
      modified: 9,
      factories: 0,
    });
    expect(
      orderedDiffs("factory", "kind")
        .slice(0, 3)
        .map((diff) => diff.file),
    ).toEqual(["infra/cloud/factory.go", "infra/local/factory.go", "infra/memory/factory.go"]);
  });
});
