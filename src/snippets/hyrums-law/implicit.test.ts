import { describe, expect, it } from "vitest";

import { createRng } from "@/shared/sim/rng";
import {
  expectedDepended,
  logSpaced,
  NotFoundError,
  unordered,
} from "@/snippets/hyrums-law/implicit";

describe("hyrums-law model", () => {
  it("expects 1 - (1 - p)^N for one behaviour", () => {
    expect(expectedDepended([0.001], 1000).mean).toBeCloseTo(1 - 0.999 ** 1000, 12);
    expect(expectedDepended([0.5, 0.5], 1)).toEqual({ mean: 1, sd: Math.sqrt(0.5) });
  });

  it("approaches every behaviour as users grow", () => {
    const ps = logSpaced(40, 0.1, 0.0001);
    expect(ps[0]).toBeCloseTo(0.1, 12);
    expect(ps[39]).toBeCloseTo(0.0001, 12);
    const means = [1, 10, 100, 1000, 10000, 100000].map((n) => expectedDepended(ps, n).mean);
    expect(means).toEqual(means.toSorted((a, b) => a - b));
    expect(means.at(-1)).toBeGreaterThan(39.99);
  });
});

describe("hyrums-law defences", () => {
  it("returns the same items in a different order", () => {
    const random = createRng(7);
    const tags = ["kitchen", "gift", "ceramic"];
    const firsts = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const out = unordered(tags, random);
      expect(out.toSorted()).toEqual(tags.toSorted());
      firsts.add(out[0] ?? "");
    }
    expect(firsts.size).toBe(3);
    expect(tags).toEqual(["kitchen", "gift", "ceramic"]);
  });

  it("lets callers read the id without parsing the message", () => {
    const error = new NotFoundError(7);
    expect(error).toBeInstanceOf(Error);
    expect({ code: error.code, id: error.id }).toEqual({ code: "NOT_FOUND", id: 7 });
  });
});
