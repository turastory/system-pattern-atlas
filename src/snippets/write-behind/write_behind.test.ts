import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { UPSERT_MANY_SQL } from "@/snippets/write-behind/writeBehind";
import sql from "@/snippets/write-behind/write_behind.sql?raw";

/** Statements in the file, without comments, each ending at its semicolon. */
const statements = sql
  .split("\n")
  .filter((line) => !line.startsWith("--"))
  .join(" ")
  .split(";")
  .map((statement) => statement.replace(/\s+/g, " ").trim())
  .filter(Boolean);

/** Rows of research/verify/write-behind/run.mjs against postgres:17.12. */
function recorded(): { metric: string; value: string }[] {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/write-behind/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  const metric = header.indexOf("metric");
  const value = header.indexOf("value");
  return lines.map((cells) => ({ metric: cells[metric] ?? "", value: cells[value] ?? "" }));
}

describe("write-behind SQL", () => {
  it("is the same SQL the TypeScript example sends", () => {
    expect(statements[0]).toBe(
      "CREATE TABLE items (id text PRIMARY KEY, value text NOT NULL, version bigint NOT NULL)",
    );
    expect(statements[1]).toBe(UPSERT_MANY_SQL);
  });

  it("only uses the upsert the recorded run executed on PostgreSQL 17", () => {
    const executed = recorded()
      .filter((row) => row.metric === "statement")
      .map((row) => row.value);
    expect(executed).toContain(statements[1]);
  });
});
