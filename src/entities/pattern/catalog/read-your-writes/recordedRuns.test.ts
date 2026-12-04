import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/read-your-writes/recordedRuns";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/read-your-writes/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("read your writes recorded rows match results.tsv", () => {
  const rows = readResults();

  it("copies every row exactly", () => {
    expect(RECORDED.rows).toHaveLength(rows.length);
    RECORDED.rows.forEach((row, index) => {
      expect(rows[index]).toMatchObject({
        case: row.case,
        step: row.step,
        session: row.session,
        node: row.node,
        statement: row.statement,
        result: row.result,
        value: row.value,
        note: row.note,
      });
      const ms = (text: string | undefined) => (text ? Number(text) : null);
      expect(ms(rows[index]?.invoked_ms)).toBe(row.invokedMs);
      expect(ms(rows[index]?.responded_ms)).toBe(row.respondedMs);
    });
  });

  it("records the date, image and server version", () => {
    expect(rows[0]).toMatchObject({
      date: RECORDED.date,
      image: RECORDED.image,
      server_version: RECORDED.version,
    });
  });
});
