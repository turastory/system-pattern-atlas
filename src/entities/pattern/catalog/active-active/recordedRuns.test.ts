import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/active-active/recordedRuns";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/active-active/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("active-active recorded rows match results.tsv", () => {
  const rows = readResults();

  it("copies every row exactly", () => {
    expect(RECORDED.rows).toHaveLength(rows.length);
    RECORDED.rows.forEach((row, index) => {
      expect(rows[index]).toMatchObject({
        image: row.image,
        case: row.case,
        phase: row.phase,
        step: row.step,
        node: row.node,
        result: row.result,
        value: row.value,
        note: row.note,
      });
      const ms = rows[index]?.t_ms;
      expect(ms ? Number(ms) : null).toBe(row.tMs);
    });
  });

  it("records the date and the images", () => {
    expect(rows[0]?.date).toBe(RECORDED.date);
    const images = new Set(RECORDED.rows.map((row) => row.image.split(" ")[0]));
    expect(images).toEqual(new Set(["nginx:1.29.3-alpine", "postgres:17.12"]));
  });
});
