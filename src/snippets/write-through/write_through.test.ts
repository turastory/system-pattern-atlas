import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { SELECT_SQL, UPSERT_SQL } from "@/snippets/write-through/writeThrough";
import sql from "@/snippets/write-through/write_through.sql?raw";

/** Statements in the file, without comments, each ending at its semicolon. */
const statements = sql
  .split("\n")
  .filter((line) => !line.startsWith("--"))
  .join(" ")
  .split(";")
  .map((statement) => statement.replace(/\s+/g, " ").trim())
  .filter(Boolean);

/** Rows of research/verify/write-through/run.mjs against postgres:17.12. */
function recorded(): { metric: string; value: string }[] {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/write-through/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  const metric = header.indexOf("metric");
  const value = header.indexOf("value");
  return lines.map((cells) => ({ metric: cells[metric] ?? "", value: cells[value] ?? "" }));
}

describe("write-through SQL", () => {
  it("is the same SQL the TypeScript example sends", () => {
    expect(statements[1]).toBe(UPSERT_SQL);
    expect(statements[2]).toBe(SELECT_SQL);
  });

  it("only uses statements the recorded run executed on PostgreSQL 17", () => {
    const executed = recorded()
      .filter((row) => row.metric === "statement")
      .map((row) => row.value);
    expect(executed).toContain(statements[1]);
    expect(executed).toContain(statements[2]);
    expect(statements[0]).toBe("CREATE TABLE items (id text PRIMARY KEY, value text NOT NULL)");
  });
});
