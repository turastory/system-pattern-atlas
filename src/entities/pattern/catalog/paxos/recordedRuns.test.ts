import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/paxos/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
function read(file: string) {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/paxos", file),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("paxos recorded rows match the evidence file", () => {
  const rows = read("results.tsv");

  it("copies every row exactly and in order", () => {
    expect(RECORDED.rows).toHaveLength(rows.length);
    RECORDED.rows.forEach((row, index) => {
      const item = rows[index]!;
      expect(
        [item.run_id, Number(item.step), item.node, item.metric, item.value, item.note],
        `row ${index}`,
      ).toEqual([row.run, row.step, row.node, row.metric, row.value, row.note]);
    });
  });

  it("names the image and the Go version of the run", () => {
    for (const item of rows)
      expect([item.image, item.server_version]).toEqual([RECORDED.image, RECORDED.version]);
  });
});
