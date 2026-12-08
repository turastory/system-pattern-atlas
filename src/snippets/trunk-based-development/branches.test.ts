import { describe, expect, it } from "vitest";

import {
  ageHours,
  changedLines,
  divergence,
  isShortLived,
  MAX_AGE_HOURS,
  parseNumstat,
  summarize,
  type BranchMerge,
} from "@/snippets/trunk-based-development/branches";

const merge = (
  branch: string,
  hours: number,
  lines: [number, number],
  conflict = 0,
): BranchMerge => ({
  branch,
  ageHours: hours,
  divergence: { branchLines: lines[0], trunkLines: lines[1], sharedFiles: [] },
  conflictLines: conflict,
});

describe("trunk-based-development branches", () => {
  it("parses git diff --numstat, counting binary files as 0", () => {
    const changes = parseNumstat("3\t1\tcheckout/quote.go\n-\t-\tlogo.png\n\n");
    expect(changes).toEqual([
      { file: "checkout/quote.go", added: 3, removed: 1 },
      { file: "logo.png", added: 0, removed: 0 },
    ]);
    expect(changedLines(changes)).toBe(4);
  });

  it("names the files both sides changed", () => {
    const branch = parseNumstat("5\t0\tcheckout/quote.go\n1\t0\tcheckout/routes.go");
    const trunk = parseNumstat("2\t2\tcheckout/routes.go\n9\t0\tcheckout/bulk.go");
    expect(divergence(branch, trunk)).toEqual({
      branchLines: 6,
      trunkLines: 13,
      sharedFiles: ["checkout/routes.go"],
    });
  });

  it("measures age from the first commit and holds the two day limit", () => {
    expect(ageHours(0, 103 * 3600)).toBe(103);
    expect(ageHours(10, 0)).toBe(0);
    expect(MAX_AGE_HOURS).toBe(48);
    expect(isShortLived(48)).toBe(true);
    expect(isShortLived(48.1)).toBe(false);
  });

  it("summarizes a history", () => {
    const summary = summarize([
      merge("cho/d1", 5, [1, 0]),
      merge("feature/bulk-pricing", 54, [36, 2]),
      merge("feature/coupon", 103, [46, 43], 7),
    ]);
    expect(summary).toEqual({
      merges: 3,
      maxAgeHours: 103,
      longLived: ["feature/bulk-pricing", "feature/coupon"],
      maxDivergedLines: 89,
      conflictedMerges: 1,
      conflictLines: 7,
    });
    expect(summarize([])).toMatchObject({ merges: 0, maxAgeHours: 0, maxDivergedLines: 0 });
  });
});
