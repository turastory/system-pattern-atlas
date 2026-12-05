import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/gossip-protocol/recordedRuns";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/gossip-protocol/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("gossip-protocol recorded rows match results.tsv", () => {
  const rows = readResults();

  it("copies every row exactly", () => {
    expect(RECORDED.rows).toHaveLength(rows.length);
    RECORDED.rows.forEach(([kase, n, run, node, kind, ms, value, note], index) => {
      expect(rows[index]).toMatchObject({ case: kase, node, kind, value, note });
      expect(Number(rows[index]?.n)).toBe(n);
      expect(Number(rows[index]?.run)).toBe(run);
      expect(Number(rows[index]?.ms)).toBe(ms);
    });
  });

  it("records the date, image, Go and memberlist versions", () => {
    expect(rows[0]).toMatchObject({
      date: RECORDED.date,
      image: RECORDED.image,
      go: RECORDED.go,
      memberlist: RECORDED.memberlist,
    });
    expect(RECORDED.memberlist).toBe("v0.5.4");
  });
});
