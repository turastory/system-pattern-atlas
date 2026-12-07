import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/proxy/recordedRuns";
import { hitRate, ms, overheadNs } from "@/entities/pattern/catalog/proxy/simulation";

describe("proxy scenes", () => {
  it("rounds milliseconds the way the story writes them", () => {
    expect(ms(RECORDED.startup.eager.constructMs)).toBe(28.6);
    expect(ms(RECORDED.startup.lazy.constructMs)).toBe(0.003);
    expect(ms(RECORDED.startup.lazy.firstGetMs)).toBe(29);
  });

  it("reads hit rates from the replay", () => {
    expect(RECORDED.cache.rows.map(hitRate)).toEqual([0, 38.1, 61.2, 81.8]);
    for (const row of RECORDED.cache.rows)
      expect(row.hits + row.storeGets).toBe(RECORDED.cache.requests);
  });

  it("reads the overhead per call from the benchmark medians", () => {
    expect(overheadNs("lazy")).toBe(2.94);
    expect(overheadNs("guard")).toBe(0.51);
    expect(overheadNs("cachingHit")).toBe(4.9);
  });
});
