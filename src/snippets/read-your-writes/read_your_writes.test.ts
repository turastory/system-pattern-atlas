import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { CAUGHT_UP_SQL, TOKEN_SQL } from "@/snippets/read-your-writes/readYourWrites";
import sql from "@/snippets/read-your-writes/read_your_writes.sql?raw";

/** Statements in the file, without comments, each ending at its semicolon. */
const statements = sql
  .split("\n")
  .filter((line) => !line.startsWith("--"))
  .join(" ")
  .split(";")
  .map((statement) => statement.replace(/\s+/g, " ").trim())
  .filter(Boolean);

/** Statements that research/verify/read-your-writes/run.mjs sent to postgres:17.12. */
function recordedStatements(): string[] {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/read-your-writes/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  const column = header.indexOf("statement");
  return lines.map((cells) => cells[column] ?? "");
}

describe("read your writes SQL", () => {
  it("is the same SQL the TypeScript example sends", () => {
    expect(statements[0]).toBe(TOKEN_SQL);
    expect(statements[1]).toBe(CAUGHT_UP_SQL);
  });

  it("only uses statements the recorded run executed on PostgreSQL 17", () => {
    const recorded = recordedStatements();
    expect(recorded).toContain(TOKEN_SQL);
    // The run logs the check with the token filled in.
    expect(
      recorded.some((line) =>
        /^SELECT pg_last_wal_replay_lsn\(\) >= '0\/[0-9A-F]+'::pg_lsn AS caught_up$/.test(line),
      ),
    ).toBe(true);
    expect(recorded).toContain(statements[2]);
  });
});
