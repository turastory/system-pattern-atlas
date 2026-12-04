import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/replication-lag/recordedRuns";
import { recordedFrom, type TsvRow } from "@/entities/pattern/catalog/replication-lag/simulation";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
function readResults(file: string): TsvRow[] {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), `evidence/verify/replication-lag/${file}`),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("replication lag recorded runs match the results files", () => {
  it("rebuilds RECORDED exactly from postgres-results.tsv and mysql-results.tsv", () => {
    expect(
      recordedFrom(readResults("postgres-results.tsv"), readResults("mysql-results.tsv")),
    ).toEqual(RECORDED);
  });

  it("records the images and server versions", () => {
    expect(RECORDED.postgres.image).toMatch(/^postgres:17\./);
    expect(RECORDED.postgres.version).toMatch(/^17\./);
    expect(RECORDED.mysql.image).toMatch(/^mysql:8\.4\./);
    expect(RECORDED.mysql.version).toMatch(/^8\.4\./);
  });
});
