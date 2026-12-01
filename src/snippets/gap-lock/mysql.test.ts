import { describe, expect, it } from "vitest";

import config from "@/snippets/gap-lock/my.cnf?raw";

/**
 * Documented values (MySQL 8.4 Reference Manual, read 2026-12-01):
 * - transaction_isolation: READ-UNCOMMITTED, READ-COMMITTED, REPEATABLE-READ, SERIALIZABLE
 *   https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html
 * - innodb_status_output_locks: boolean, default OFF
 *   https://dev.mysql.com/doc/refman/8.4/en/innodb-parameters.html#sysvar_innodb_status_output_locks
 * - innodb_lock_wait_timeout: integer seconds, default 50
 *   https://dev.mysql.com/doc/refman/8.4/en/innodb-parameters.html#sysvar_innodb_lock_wait_timeout
 * The file itself was also checked by mysqld --validate-config and loaded by mysql:8.4.13 in
 * Docker (research/verify/gap-lock/verify-snippets.sh).
 */
const SETTINGS: Readonly<Record<string, (value: string) => boolean>> = {
  transaction_isolation: (value) =>
    ["READ-UNCOMMITTED", "READ-COMMITTED", "REPEATABLE-READ", "SERIALIZABLE"].includes(value),
  innodb_status_output_locks: (value) => ["ON", "OFF", "1", "0"].includes(value),
  innodb_lock_wait_timeout: (value) => /^[1-9]\d*$/.test(value),
};

function entries(text: string): [string, string][] {
  return text
    .split("\n")
    .map((line) => /^([a-z_]+)\s*=\s*(\S+)\s*$/.exec(line.trim()))
    .filter((match) => match !== null)
    .map((match) => [match[1] ?? "", match[2] ?? ""]);
}

describe("gap lock my.cnf", () => {
  it("puts the settings under [mysqld]", () => {
    expect(config).toMatch(/^\[mysqld\]$/m);
  });

  it("uses documented settings with documented values", () => {
    const found = entries(config);
    expect(found.map(([name]) => name)).toEqual([
      "transaction_isolation",
      "innodb_status_output_locks",
      "innodb_lock_wait_timeout",
    ]);
    for (const [name, value] of found) {
      expect(SETTINGS[name]?.(value), `${name} = ${value}`).toBe(true);
    }
  });
});
