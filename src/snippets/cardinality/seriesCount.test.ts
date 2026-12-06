import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  metricSeries,
  passesSampleLimit,
  seriesCount,
  seriesPerLabelSet,
} from "@/snippets/cardinality/seriesCount";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(resolve(process.cwd(), "evidence/verify/cardinality/results.tsv"), "utf8")
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => line.split("\t"));
const value = (run: string, metric: string) => {
  const found = rows.find((cells) => cells[0] === run && cells[6] === metric);
  if (!found) throw new Error(`no row ${run} ${metric}`);
  return Number(found[7]);
};
/** client_golang DefBuckets: .005 .01 .025 .05 .1 .25 .5 1 2.5 5 10. */
const DEF_BUCKETS = 11;

describe("cardinality seriesCount", () => {
  it("multiplies the distinct values of each label", () => {
    expect(seriesCount([3, 2])).toBe(6);
    expect(seriesCount([3, 2, 10_000])).toBe(60_000);
    expect(seriesCount([])).toBe(1);
  });

  it("counts a classic histogram's buckets, +Inf, _sum and _count", () => {
    expect(seriesPerLabelSet("classic-histogram", DEF_BUCKETS)).toBe(14);
    expect(seriesPerLabelSet("native-histogram")).toBe(1);
    expect(seriesPerLabelSet("summary", 0, 3)).toBe(5);
  });

  it("predicts the series Prometheus stored in the recorded runs", () => {
    for (const n of [10, 1000, 10000, 100000])
      expect(value(`ca/user-${n}`, "requests_series")).toBe(metricSeries(6 + n, "counter"));
    for (const n of [10, 1000, 10000])
      expect(value(`ca/classic-${n}`, "duration_series")).toBe(
        metricSeries(6 + n, "classic-histogram", DEF_BUCKETS),
      );
    for (const n of [1000, 10000])
      expect(value(`ca/native-${n}`, "duration_series")).toBe(
        metricSeries(6 + n, "native-histogram"),
      );
    expect(value("ca/template-10000", "requests_series")).toBe(6);
  });

  it("fails a scrape over sample_limit, as the recorded run did", () => {
    expect(passesSampleLimit(10_015, 5_000)).toBe(false);
    expect(passesSampleLimit(10_015, 0)).toBe(true);
    expect(value("ca/limit-10000", "samples_scraped")).toBe(10_015);
    expect(value("ca/limit-10000", "up")).toBe(0);
    expect(value("ca/limit-10000", "requests_series")).toBe(0);
  });
});
