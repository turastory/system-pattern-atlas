import { describe, expect, it } from "vitest";

import config from "@/snippets/serializable-snapshot-isolation/postgresql.conf?raw";

/**
 * Settings and allowed values from the PostgreSQL 17 docs (read 2026-12-04):
 * - default_transaction_isolation, idle_in_transaction_session_timeout:
 *   https://www.postgresql.org/docs/17/runtime-config-client.html
 * - max_pred_locks_per_transaction, max_pred_locks_per_relation, max_pred_locks_per_page:
 *   https://www.postgresql.org/docs/17/runtime-config-locks.html
 * - random_page_cost: https://www.postgresql.org/docs/17/runtime-config-query.html
 * postgres:17.12 also starts with this file as its config file
 * (research/verify/serializable-snapshot-isolation/verify-snippets.sh).
 */
const SETTINGS: Readonly<Record<string, (value: string) => boolean>> = {
  default_transaction_isolation: (value) =>
    ["read uncommitted", "read committed", "repeatable read", "serializable"].includes(value),
  max_pred_locks_per_transaction: (value) => /^\d+$/.test(value) && Number(value) > 0,
  // Zero or more is an absolute limit; a negative value divides max_pred_locks_per_transaction.
  max_pred_locks_per_relation: (value) => /^-?\d+$/.test(value),
  max_pred_locks_per_page: (value) => /^\d+$/.test(value),
  random_page_cost: (value) => /^\d+(\.\d+)?$/.test(value),
  idle_in_transaction_session_timeout: (value) => /^\d+(ms|s|min|h|d)?$/.test(value),
};

/** `name = value` lines, without quotes or trailing comments. */
function entries(text: string): [string, string][] {
  return text
    .split("\n")
    .map((line) => /^([a-z_]+)\s*=\s*'?([^'#]*?)'?\s*(#.*)?$/.exec(line.trim()))
    .filter((match) => match !== null)
    .map((match) => [match[1] ?? "", (match[2] ?? "").trim()]);
}

describe("SSI postgresql.conf", () => {
  it("uses documented settings with valid values", () => {
    const found = entries(config);
    expect(found.map(([name]) => name)).toEqual(Object.keys(SETTINGS));
    for (const [name, value] of found)
      expect(SETTINGS[name]?.(value), `${name} = ${value}`).toBe(true);
  });

  it("makes SERIALIZABLE the default and doubles the predicate lock table", () => {
    expect(config).toMatch(/^default_transaction_isolation = 'serializable'$/m);
    expect(config).toMatch(/^max_pred_locks_per_transaction = 128 /m);
  });
});
