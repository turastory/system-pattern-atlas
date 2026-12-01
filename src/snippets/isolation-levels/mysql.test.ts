import { describe, expect, it } from "vitest";

import config from "@/snippets/isolation-levels/my.cnf?raw";

/**
 * Valid values from the MySQL 8.4 Reference Manual, transaction_isolation
 * (https://dev.mysql.com/doc/refman/8.4/en/server-system-variables.html#sysvar_transaction_isolation)
 * and SET TRANSACTION, which says option values use dashes rather than spaces
 * (https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html), read 2026-12-01.
 * The file itself was loaded by mysql:8.4.13 in Docker (research/verify/isolation-levels/verify-config.sh).
 */
const OPTIONS: Readonly<Record<string, readonly string[]>> = {
  "transaction-isolation": [
    "READ-UNCOMMITTED",
    "READ-COMMITTED",
    "REPEATABLE-READ",
    "SERIALIZABLE",
  ],
};

function entries(text: string): [string, string][] {
  return text
    .split("\n")
    .map((line) => /^([a-z_-]+)\s*=\s*(\S+)\s*$/.exec(line.trim()))
    .filter((match) => match !== null)
    .map((match) => [match[1] ?? "", match[2] ?? ""]);
}

describe("isolation levels my.cnf", () => {
  it("puts the options in the [mysqld] group", () => {
    expect(config).toMatch(/^\[mysqld\]$/m);
  });

  it("uses documented options with documented values", () => {
    const found = entries(config);
    expect(found.length).toBeGreaterThan(0);
    for (const [name, value] of found) {
      expect(OPTIONS[name], name).toBeDefined();
      expect(OPTIONS[name]).toContain(value);
    }
  });

  it("sets READ-COMMITTED", () => {
    expect(config).toMatch(/^transaction-isolation = READ-COMMITTED$/m);
  });
});
