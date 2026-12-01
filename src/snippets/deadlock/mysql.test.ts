import { describe, expect, it } from "vitest";

import config from "@/snippets/deadlock/my.cnf?raw";

/**
 * Documented values (MySQL 8.4 Reference Manual, read 2026-12-01):
 * - innodb_deadlock_detect: boolean, default ON
 *   https://dev.mysql.com/doc/refman/8.4/en/innodb-parameters.html#sysvar_innodb_deadlock_detect
 * - innodb_lock_wait_timeout: integer seconds, default 50
 *   https://dev.mysql.com/doc/refman/8.4/en/innodb-parameters.html#sysvar_innodb_lock_wait_timeout
 * - innodb_print_all_deadlocks: boolean, default OFF
 *   https://dev.mysql.com/doc/refman/8.4/en/innodb-parameters.html#sysvar_innodb_print_all_deadlocks
 * - log_error_verbosity: 1 (errors), 2 (and warnings, the default), 3 (and information)
 *   https://dev.mysql.com/doc/refman/8.4/en/server-system-variables.html#sysvar_log_error_verbosity
 * The file itself was also checked by mysqld --validate-config and loaded by mysql:8.4.13 in
 * Docker (research/verify/deadlock/verify-snippets.sh).
 */
const BOOLEAN = ["ON", "OFF", "1", "0"];
const SETTINGS: Readonly<Record<string, (value: string) => boolean>> = {
  innodb_deadlock_detect: (value) => BOOLEAN.includes(value),
  innodb_lock_wait_timeout: (value) => /^[1-9]\d*$/.test(value),
  innodb_print_all_deadlocks: (value) => BOOLEAN.includes(value),
  log_error_verbosity: (value) => ["1", "2", "3"].includes(value),
};

function entries(text: string): [string, string][] {
  return text
    .split("\n")
    .map((line) => /^([a-z_]+)\s*=\s*(\S+)\s*$/.exec(line.trim()))
    .filter((match) => match !== null)
    .map((match) => [match[1] ?? "", match[2] ?? ""]);
}

describe("deadlock my.cnf", () => {
  it("puts the settings under [mysqld]", () => {
    expect(config).toMatch(/^\[mysqld\]$/m);
  });

  it("uses documented settings with documented values", () => {
    const found = entries(config);
    expect(found.map(([name]) => name)).toEqual([
      "innodb_deadlock_detect",
      "innodb_lock_wait_timeout",
      "innodb_print_all_deadlocks",
      "log_error_verbosity",
    ]);
    for (const [name, value] of found) {
      expect(SETTINGS[name]?.(value), `${name} = ${value}`).toBe(true);
    }
  });

  it("keeps deadlock detection on", () => {
    expect(Object.fromEntries(entries(config)).innodb_deadlock_detect).toBe("ON");
  });
});
