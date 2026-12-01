import { describe, expect, it } from "vitest";

import sql from "@/snippets/idempotency-key/idempotency_keys.sql?raw";

/*
 * PostgreSQL 17.12 runs this file in research/verify/idempotency-key/run.sh: the DDL, then the
 * TypeScript example's handleIdempotent on a store that sends these statements (first request,
 * replay, 409 under a real concurrent request, 422, expiry, purge). This test pins the parts
 * the examples rely on.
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

describe("idempotency_keys.sql", () => {
  it("has one statement per store method, plus the purge job", () => {
    expect(Object.keys(named)).toEqual([
      "ddl",
      "insert",
      "get",
      "takeOver",
      "complete",
      "release",
      "purge",
    ]);
  });

  it("scopes keys to the account and caps them at 255 characters", () => {
    expect(named.ddl).toContain("PRIMARY KEY (account_id, key)");
    expect(named.ddl).toContain("CHECK (length(key) BETWEEN 1 AND 255)");
  });

  it("claims a key with one INSERT that never overwrites", () => {
    expect(named.insert).toContain("ON CONFLICT (account_id, key) DO NOTHING");
  });

  it("re-checks expiry and the lock timeout inside the takeover UPDATE", () => {
    expect(named.takeOver).toMatch(/created_at <= now\(\) - \$4::interval/);
    expect(named.takeOver).toMatch(/locked_at <= now\(\) - \$5::interval/);
    expect(named.takeOver).toContain("fingerprint = $3 AND response_status IS NULL");
  });

  it("never releases a key that already has a response", () => {
    expect(named.release).toContain("response_status IS NULL");
  });
});
