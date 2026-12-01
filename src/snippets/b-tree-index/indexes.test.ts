import { describe, expect, it } from "vitest";

import sql from "@/snippets/b-tree-index/indexes.sql?raw";

/**
 * Checks the statements in indexes.sql. The file itself was run on postgres:17.12 and
 * mysql:8.4.13 in Docker, and the queries in its comments were EXPLAINed there
 * (research/verify/b-tree-index/verify-config.sh).
 */
const statements = sql
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n")
  .split(";")
  .map((statement) => statement.replace(/\s+/g, " ").trim())
  .filter(Boolean);

/** The queries the file says the composite index serves, from its comments. */
const served = [...sql.matchAll(/^--\s+(WHERE|SELECT) (.+?)(?:\s{2,}\(.*\))?$/gm)].map(
  (match) => `${match[1]} ${match[2]}`,
);

describe("indexes.sql", () => {
  it("creates the table and one composite index", () => {
    expect(statements.map((statement) => statement.split(" (")[0])).toEqual([
      "CREATE TABLE orders",
      "CREATE INDEX orders_customer_created ON orders",
    ]);
  });

  it("puts the equality column first so every served query starts with it", () => {
    const columns = /\(([^)]+)\)$/.exec(statements[1] ?? "")?.[1]?.split(", ") ?? [];
    expect(columns).toEqual(["customer_id", "created_at"]);
    expect(served).toHaveLength(4);
    for (const query of served) expect(query).toMatch(/WHERE customer_id = \?/);
  });
});
