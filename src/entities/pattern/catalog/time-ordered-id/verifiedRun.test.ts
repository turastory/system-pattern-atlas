import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { megabytes, PG_RUN } from "@/entities/pattern/catalog/time-ordered-id/verifiedRun";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/time-ordered-id/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("time-ordered id recorded run matches results.tsv", () => {
  const rows = readResults();
  const value = (kase: string, key: string, metric: string) =>
    rows.find((row) => row.case === kase && row.key === key && row.metric === metric)?.value;

  it("records the image and version", () => {
    expect(rows[0]).toMatchObject({ date: PG_RUN.date, image: PG_RUN.image });
    expect(rows[0]?.server_version?.startsWith(PG_RUN.version)).toBe(true);
  });

  it("copies every index measurement exactly", () => {
    for (const result of PG_RUN.index) {
      expect(value("index", result.key, "rows")).toBe(String(PG_RUN.rows));
      expect(value("index", result.key, "index_bytes")).toBe(String(result.indexBytes));
      expect(value("index", result.key, "leaf_pages")).toBe(String(result.leafPages));
      expect(Number(value("index", result.key, "avg_leaf_density"))).toBe(result.avgLeafDensity);
      expect(Number(value("index", result.key, "leaf_fragmentation"))).toBe(
        result.leafFragmentation,
      );
    }
  });

  it("copies the order counts", () => {
    expect(value("order", "uuidv7", "ids")).toBe(String(PG_RUN.orderIds));
    expect(value("order", "uuidv7", "inversions")).toBe(String(PG_RUN.inversions.uuidv7));
    expect(value("order", "uuidv4", "inversions")).toBe(String(PG_RUN.inversions.uuidv4));
    expect(value("order", "uuidv7", "distinct_ms")).toBe(String(PG_RUN.uuidv7DistinctMs));
  });

  it("shows the uuidv4 index largest and least dense", () => {
    const [bigint, v7, v4] = PG_RUN.index;
    if (!bigint || !v7 || !v4) throw new Error("three results");
    expect(v4.indexBytes).toBeGreaterThan(v7.indexBytes);
    expect(v7.indexBytes).toBeGreaterThan(bigint.indexBytes);
    expect(v4.avgLeafDensity).toBeLessThan(v7.avgLeafDensity);
    expect(megabytes(v4.indexBytes)).toBe("39.3");
  });
});
