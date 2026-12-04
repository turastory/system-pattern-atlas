import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { timestampOf } from "@/snippets/time-ordered-id/timeOrderedId";
import sql from "@/snippets/time-ordered-id/uuidv7.sql?raw";

/**
 * uuidv7.sql ran as written on postgres:18 in Docker (research/verify/time-ordered-id/run.sh,
 * case "snippet"). uuidv7() and uuid_extract_timestamp() are PostgreSQL 18 functions:
 * https://www.postgresql.org/docs/18/functions-uuid.html
 */
const statements = sql
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n")
  .split(";")
  .map((statement) => statement.replace(/\s+/g, " ").trim())
  .filter(Boolean);

function recorded() {
  return readFileSync(resolve(process.cwd(), "evidence/verify/time-ordered-id/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .slice(1)
    .map((line) => line.split("\t"))
    .filter((cells) => cells[4] === "snippet");
}

describe("uuidv7.sql", () => {
  it("creates the table with a uuidv7() default key, inserts, then selects by id", () => {
    expect(statements[0]).toMatch(
      /^CREATE TABLE events \( id uuid PRIMARY KEY DEFAULT uuidv7\(\),/,
    );
    expect(statements[1]).toMatch(/^INSERT INTO events \(payload\) VALUES/);
    expect(statements[2]).toMatch(/uuid_extract_timestamp\(id\).* ORDER BY id$/);
    expect(statements).toHaveLength(3);
  });

  it("returned the rows in insert order with their creation time in the id", () => {
    const rows = recorded();
    expect(rows.map((cells) => cells[5])).toEqual(["signup", "login", "logout"]);
    for (const cells of rows) {
      const [id, createdAt] = cells[7]!.split(" ");
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
      expect(timestampOf(id!)).toBe(Date.parse(createdAt!));
    }
  });
});
