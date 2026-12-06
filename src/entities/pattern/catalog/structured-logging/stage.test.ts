import { describe, expect, it } from "vitest";

import { QUERY, TRUTH } from "@/entities/pattern/catalog/structured-logging/simulation";
import {
  fit,
  share,
  shortTime,
  THUMB_QUERY,
  THUMB_TIMING,
} from "@/entities/pattern/catalog/structured-logging/stage";

describe("structured-logging stage", () => {
  it("keeps the thumbnail's numbers equal to the recorded ones", () => {
    expect(THUMB_QUERY.truth).toBe(TRUTH.users);
    for (const [thumb, run] of [
      [THUMB_QUERY.grep, QUERY.grepNaive],
      [THUMB_QUERY.jq, QUERY.jq],
    ] as const)
      expect(thumb).toEqual({
        found: run.found,
        misses: run.misses.length,
        falseMatches: run.falseMatches.length,
      });
    expect(THUMB_TIMING.periodMs).toBeLessThanOrEqual(9_000);
    expect(THUMB_TIMING.stillAtMs).toBeGreaterThan(THUMB_TIMING.fillMs);
  });

  it("shortens lines for the scenes", () => {
    expect(shortTime("57002:2026-12-06T10:09:41.500Z POST /checkout")).toBe(
      "10:09:41 POST /checkout",
    );
    expect(fit("abcdef", 4)).toBe("abc…");
    expect(fit("abc", 4)).toBe("abc");
    expect(share(5, 10)).toBe(0.5);
    expect(share(20, 10)).toBe(1);
  });
});
