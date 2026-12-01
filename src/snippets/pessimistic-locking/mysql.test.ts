import { describe, expect, it } from "vitest";

import config from "@/snippets/pessimistic-locking/my.cnf?raw";

/**
 * Documented values from the MySQL 8.4 Reference Manual, InnoDB Startup Options and System
 * Variables (https://dev.mysql.com/doc/refman/8.4/en/innodb-parameters.html, read 2026-12-01):
 * innodb_lock_wait_timeout is an integer from 1 to 1073741824 seconds (default 50);
 * innodb_rollback_on_timeout and innodb_print_all_deadlocks are booleans (default OFF).
 * The file itself was loaded by mysql:8.4.13 in Docker
 * (research/verify/pessimistic-locking/verify-snippets.sh).
 */
const BOOLEAN = ["ON", "OFF", "0", "1"];
const OPTIONS: Readonly<Record<string, (value: string) => boolean>> = {
  innodb_lock_wait_timeout: (value) =>
    /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 1073741824,
  innodb_rollback_on_timeout: (value) => BOOLEAN.includes(value),
  innodb_print_all_deadlocks: (value) => BOOLEAN.includes(value),
};

function entries(text: string): [string, string][] {
  return text
    .split("\n")
    .map((line) => /^([a-z_-]+)\s*=\s*(\S+)\s*$/.exec(line.trim()))
    .filter((match) => match !== null)
    .map((match) => [match[1] ?? "", match[2] ?? ""]);
}

describe("pessimistic locking my.cnf", () => {
  it("puts the options in the [mysqld] group", () => {
    expect(config).toMatch(/^\[mysqld\]$/m);
  });

  it("uses documented options with documented values", () => {
    const found = entries(config);
    expect(found.map(([name]) => name)).toEqual(Object.keys(OPTIONS));
    for (const [name, value] of found) {
      expect(OPTIONS[name]?.(value), `${name} = ${value}`).toBe(true);
    }
  });

  it("bounds lock waits well below the 50 s default", () => {
    expect(config).toMatch(/^innodb_lock_wait_timeout = 5$/m);
  });
});
