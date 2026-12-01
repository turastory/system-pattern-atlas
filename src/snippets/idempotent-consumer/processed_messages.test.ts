import { describe, expect, it } from "vitest";

import sql from "@/snippets/idempotent-consumer/processed_messages.sql?raw";

/*
 * PostgreSQL 17.12 runs this file in research/verify/idempotent-consumer/run.sh: the DDL, then
 * the TypeScript example's processOnce and applySnapshot on a database that sends these
 * statements (crash before COMMIT, redelivery after COMMIT, two consumers racing for one id,
 * stale events, purge). This test pins the parts the examples rely on.
 */

/** Statements after a `-- name:` comment, keyed by name; the DDL comes first under "ddl". */
function statements(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  let name = "ddl";
  for (const line of text.split("\n")) {
    const header = /^-- ([a-z][A-Za-z]*):/.exec(line);
    if (header?.[1]) name = header[1];
    else if (!line.startsWith("--")) result[name] = `${result[name] ?? ""}${line}\n`;
  }
  return Object.fromEntries(Object.entries(result).map(([key, value]) => [key, value.trim()]));
}

const named = statements(sql);

describe("processed_messages.sql", () => {
  it("has one statement per transaction method, plus the purge job", () => {
    expect(Object.keys(named)).toEqual(["ddl", "markProcessed", "credit", "setIfNewer", "purge"]);
  });

  it("keeps ids per consumer", () => {
    expect(named.ddl).toContain("PRIMARY KEY (consumer, message_id)");
  });

  it("records an id without failing the transaction on a duplicate", () => {
    // A plain INSERT would raise unique_violation and abort the whole transaction.
    expect(named.markProcessed).toContain("ON CONFLICT (consumer, message_id) DO NOTHING");
  });

  it("only moves the account forward in the conditional update", () => {
    expect(named.setIfNewer).toContain("WHERE id = $1 AND version < $3");
  });
});
