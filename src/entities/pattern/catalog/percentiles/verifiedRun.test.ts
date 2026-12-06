import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RUN } from "@/entities/pattern/catalog/percentiles/verifiedRun";
import { shareOverBackendPercentile } from "@/snippets/percentiles/percentiles";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
const lines = readFileSync(
  resolve(process.cwd(), "evidence/verify/percentiles/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const meta = Object.fromEntries(lines.filter((cells) => cells.length === 2));
/** Rows of one kind as objects, keyed by that kind's header row. */
function table(kind: string) {
  const rows = lines.filter((cells) => cells[0] === kind);
  const [header = [], ...data] = rows;
  return data.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}
const num = (value: string | undefined) => Number(value);

describe("percentiles recorded run matches results.tsv", () => {
  it("records the date, image and a passing promtool run", () => {
    expect(meta.date).toBe(RUN.date);
    expect(meta.go_image).toBe(RUN.goImage);
    expect(meta.go_version).toBe(RUN.goVersion);
    expect(meta.promtool_check).toBe("SUCCESS: 2 rules found");
    expect(meta.promtool_test).toBe("SUCCESS");
  });

  it("copies the open-loop and sample summaries", () => {
    const summary = table("summary");
    for (const [scenario, expected] of [
      ["open-intended", RUN.open],
      ["samples-all", RUN.samples.all],
    ] as const) {
      const got = summary.find((row) => row.scenario === scenario);
      expect(num(got?.count)).toBe(expected.count);
      expect(num(got?.mean_ms)).toBe(expected.meanMs);
      expect(num(got?.p50_ms)).toBe(expected.p50Ms);
      expect(num(got?.p90_ms)).toBe(expected.p90Ms);
      expect(num(got?.p99_ms)).toBe(expected.p99Ms);
      expect(num(got?.p999_ms)).toBe(expected.p999Ms);
      expect(num(got?.max_ms)).toBe(expected.maxMs);
      expect(num(got?.over_50ms)).toBe(expected.over50);
    }
  });

  it("copies both merge cases", () => {
    const instances = table("instance");
    const merges = table("merge");
    for (const scenario of ["busy", "quiet"] as const) {
      const expected = RUN.merge[scenario];
      const rows = instances.filter((row) => row.scenario === scenario);
      expect(rows.map((row) => num(row.p99_ms))).toEqual(expected.instances.map((i) => i.p99Ms));
      expect(rows.map((row) => num(row.share))).toEqual(expected.instances.map((i) => i.share));
      expect(rows.map((row) => row.stalled === "true")).toEqual(
        expected.instances.map((i) => i.isStalled),
      );
      const merge = merges.find((row) => row.scenario === scenario);
      expect(num(merge?.avg_of_p99_ms)).toBe(expected.avgOfP99Ms);
      expect(num(merge?.merged_p99_ms)).toBe(expected.mergedP99Ms);
      expect(num(merge?.bucket_p99_ms)).toBe(expected.bucketP99Ms);
    }
  });

  it("copies every window row", () => {
    const rows = table("window");
    expect(rows).toHaveLength(RUN.samples.windows.length);
    for (const expected of RUN.samples.windows) {
      const got = rows.find((row) => num(row.size) === expected.size && num(row.q) === expected.q);
      expect(num(got?.windows)).toBe(expected.windows);
      expect(num(got?.min_ms)).toBe(expected.minMs);
      expect(num(got?.median_ms)).toBe(expected.medianMs);
      expect(num(got?.max_ms)).toBe(expected.maxMs);
      expect(num(got?.max_share)).toBe(expected.maxShare);
    }
  });

  it("copies the backend and fan-out rows", () => {
    const backend = table("backend")[0];
    expect(num(backend?.calls)).toBe(RUN.backend.calls);
    expect(num(backend?.p99_ms)).toBe(RUN.backend.p99Ms);
    const rows = table("fanout");
    for (const expected of RUN.fanout) {
      const got = rows.find((row) => num(row.n) === expected.n);
      expect(num(got?.p50_ms)).toBe(expected.p50Ms);
      expect(num(got?.p99_ms)).toBe(expected.p99Ms);
      expect(num(got?.over_backend_p99)).toBe(expected.overShare);
      expect(num(got?.formula)).toBeCloseTo(shareOverBackendPercentile(expected.n), 4);
    }
  });
});
