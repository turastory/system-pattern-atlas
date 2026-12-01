import { describe, expect, it } from "vitest";

import config from "@/snippets/lost-update/postgresql.conf?raw";

/**
 * Allowed values from the PostgreSQL 17 docs, 19.11.1 Statement Behavior:
 * https://www.postgresql.org/docs/17/runtime-config-client.html (read 2026-12-01).
 * lock_timeout takes a duration (an integer with an optional unit; 0 disables it); the docs advise
 * setting it per role or session rather than in postgresql.conf, so the file leaves it commented out.
 * The file itself was also loaded by postgres:17.12 in Docker (research/verify/lost-update/verify-config.sh).
 */
const SETTINGS: Readonly<Record<string, (value: string) => boolean>> = {
  default_transaction_isolation: (value) =>
    ["read uncommitted", "read committed", "repeatable read", "serializable"].includes(value),
  lock_timeout: (value) => /^\d+\s*(us|ms|s|min|h|d)?$/.test(value),
};

function entries(text: string): [string, string][] {
  return text
    .split("\n")
    .map((line) => /^#?\s*([a-z_]+)\s*=\s*'?([^'#]*?)'?\s*$/.exec(line.trim()))
    .filter((match) => match !== null)
    .map((match) => [match[1] ?? "", match[2] ?? ""]);
}

describe("lost update postgresql.conf", () => {
  it("uses documented settings with documented values", () => {
    const found = entries(config);
    expect(found.map(([name]) => name)).toEqual(["default_transaction_isolation", "lock_timeout"]);
    for (const [name, value] of found) {
      expect(SETTINGS[name]?.(value.toLowerCase()), `${name} = ${value}`).toBe(true);
    }
  });

  it("keeps READ COMMITTED, which the TypeScript example's waits rely on", () => {
    expect(config).toMatch(/^default_transaction_isolation = 'read committed'$/m);
  });
});
