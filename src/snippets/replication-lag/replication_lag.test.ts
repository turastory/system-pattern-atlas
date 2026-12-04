import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { LAG_SQL } from "@/snippets/replication-lag/replicationLag";
import sql from "@/snippets/replication-lag/replication_lag.sql?raw";

/** Statements in the file, without comments, each ending at its semicolon. */
const statements = sql
  .split("\n")
  .filter((line) => !line.startsWith("--"))
  .join(" ")
  .split(";")
  .map((statement) => statement.replace(/\s+/g, " ").trim())
  .filter(Boolean);

/** The `value` column of the setup rows the recorded runs logged with their queries. */
function recordedQueries(file: string): string[] {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), `evidence/verify/replication-lag/${file}`),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  const value = header.indexOf("value");
  const metric = header.indexOf("metric");
  return lines
    .filter((cells) => (cells[metric] ?? "").endsWith("_sql"))
    .map((cells) => cells[value] ?? "");
}

describe("replication lag SQL", () => {
  it("is the same primary query the TypeScript example sends", () => {
    expect(statements[0]).toBe(LAG_SQL);
  });

  it("only uses statements the recorded runs executed", () => {
    const recorded = [
      ...recordedQueries("postgres-results.tsv"),
      ...recordedQueries("mysql-results.tsv"),
    ];
    expect(statements).toHaveLength(3);
    for (const statement of statements) expect(recorded).toContain(statement);
  });
});
