import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/semi-sync-replication/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
function read(file: string) {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/semi-sync-replication", file),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("semi-sync-replication recorded rows match the evidence files", () => {
  const mysql = read("mysql-results.tsv");
  const postgres = read("postgres-results.tsv");
  const rows = [...mysql, ...postgres];

  it("copies every row exactly", () => {
    for (const row of RECORDED.rows) {
      const found = rows.find(
        (item) =>
          item.run_id === row.run &&
          item.node === row.node &&
          item.metric === row.metric &&
          item.value === row.value &&
          Number(item.t_ms) === row.tMs,
      );
      expect(found, `${row.run} ${row.metric} ${row.value}`).toBeDefined();
    }
  });

  it("names the images and versions of the runs", () => {
    expect(mysql[0]).toMatchObject({
      image: RECORDED.mysql.image,
      server_version: RECORDED.mysql.version,
    });
    expect(postgres[0]).toMatchObject({
      image: RECORDED.postgres.image,
      server_version: RECORDED.postgres.version,
    });
  });
});
