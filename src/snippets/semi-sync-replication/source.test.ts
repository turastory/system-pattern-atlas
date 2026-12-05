import { describe, expect, it } from "vitest";

import config from "@/snippets/semi-sync-replication/source.cnf?raw";
import { MYSQL_DEFAULTS } from "@/snippets/semi-sync-replication/semiSync";

/**
 * Source-side semisync variables and their allowed values from the MySQL 8.4 manual,
 * 19.1.6.2 Replication Source Options and Variables (read 2026-12-04):
 * https://dev.mysql.com/doc/refman/8.4/en/replication-options-source.html
 * Plugin library name from 19.4.10.1 Installing Semisynchronous Replication:
 * https://dev.mysql.com/doc/refman/8.4/en/replication-semisync-installation.html
 * The loose- prefix: https://dev.mysql.com/doc/refman/8.4/en/option-modifiers.html
 * mysql:8.4.13 also started with this file and reported the same values
 * (research/verify/semi-sync-replication/verify-config.sh).
 */
const DOCUMENTED: Record<string, (value: string) => boolean> = {
  plugin_load_add: (value) => value === "semisync_source.so",
  rpl_semi_sync_source_enabled: (value) => ["ON", "OFF", "1", "0"].includes(value),
  rpl_semi_sync_source_wait_point: (value) => ["AFTER_SYNC", "AFTER_COMMIT"].includes(value),
  rpl_semi_sync_source_wait_for_replica_count: (value) =>
    Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 65535,
  rpl_semi_sync_source_timeout: (value) =>
    Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 4294967295,
};

/**
 * `name = value` lines of the [mysqld] section, without comments. The loose_ prefix only tells
 * mysqld not to fail on an option it doesn't know yet (4.2.2.4 Program Option Modifiers), so it
 * is dropped before the name is checked.
 */
function entries(text: string): Map<string, string> {
  return new Map(
    text
      .split("\n")
      .map((line) => /^(?:loose_)?([a-z_]+)\s*=\s*(\S+)\s*$/.exec(line.trim()))
      .filter((match) => match !== null)
      .map((match) => [match[1] ?? "", match[2] ?? ""]),
  );
}

describe("semi-sync-replication source.cnf", () => {
  const found = entries(config);

  it("uses only documented variables with allowed values", () => {
    expect(config).toContain("[mysqld]");
    expect(found.size).toBe(5);
    for (const [name, value] of found) {
      expect(DOCUMENTED[name], name).toBeDefined();
      expect(DOCUMENTED[name]?.(value), `${name} = ${value}`).toBe(true);
    }
  });

  it("keeps the lossless wait point and shortens the timeout", () => {
    expect(found.get("rpl_semi_sync_source_wait_point")).toBe(MYSQL_DEFAULTS.waitPoint);
    expect(Number(found.get("rpl_semi_sync_source_timeout"))).toBeLessThan(
      MYSQL_DEFAULTS.timeoutMs,
    );
  });
});
