import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/horizontal-pod-autoscaler/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
function read(file: string) {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/horizontal-pod-autoscaler", file),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("horizontal-pod-autoscaler recorded rows match the evidence file", () => {
  const rows = read("results.tsv");

  it("copies every row exactly", () => {
    expect(RECORDED.rows).toHaveLength(rows.length);
    for (const row of RECORDED.rows) {
      const found = rows.find(
        (item) =>
          item.run_id === row.run &&
          item.node === row.node &&
          item.metric === row.metric &&
          item.value === row.value &&
          item.note === row.note &&
          Number(item.t_ms) === row.tMs,
      );
      expect(found, `${row.run} ${row.metric} ${row.value}`).toBeDefined();
    }
  });

  it("names the image and version of every run", () => {
    for (const { run, image, version } of RECORDED.images) {
      const first = rows.find((item) => item.run_id === run);
      expect(first, run).toMatchObject({ image, server_version: version });
    }
    expect(new Set(rows.map((item) => item.run_id))).toEqual(
      new Set(RECORDED.images.map((item) => item.run)),
    );
  });
});
