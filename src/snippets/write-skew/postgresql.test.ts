import { describe, expect, it } from "vitest";

import config from "@/snippets/write-skew/postgresql.conf?raw";

/**
 * Allowed values from the PostgreSQL 17 docs, 19.11.1 Statement Behavior:
 * https://www.postgresql.org/docs/17/runtime-config-client.html (read 2026-11-30).
 * The file itself was also loaded by postgres:17.12 in Docker (research/verify/write-skew/verify-config.sh).
 */
const SETTINGS: Readonly<Record<string, readonly string[]>> = {
  default_transaction_isolation: [
    "read uncommitted",
    "read committed",
    "repeatable read",
    "serializable",
  ],
  default_transaction_deferrable: ["on", "off", "true", "false"],
};

/** `name = value` lines, with `#name = value` lines (commented-out examples) included. */
function entries(text: string): [string, string][] {
  return text
    .split("\n")
    .map((line) => /^#?\s*([a-z_]+)\s*=\s*'?([^'#]*?)'?\s*$/.exec(line.trim()))
    .filter((match) => match !== null)
    .map((match) => [match[1] ?? "", match[2] ?? ""]);
}

describe("write skew postgresql.conf", () => {
  it("uses documented settings with documented values", () => {
    const found = entries(config);
    expect(found.length).toBeGreaterThan(0);
    for (const [name, value] of found) {
      expect(SETTINGS[name], name).toBeDefined();
      expect(SETTINGS[name]).toContain(value.toLowerCase());
    }
  });

  it("makes SERIALIZABLE the default", () => {
    expect(config).toMatch(/^default_transaction_isolation = 'serializable'$/m);
  });
});
