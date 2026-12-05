import { describe, expect, it } from "vitest";

import config from "@/snippets/rto-rpo/postgresql.conf?raw";
import { worstCaseRpoMs } from "@/snippets/rto-rpo/recoveryObjectives";

/*
 * PostgreSQL 17 settings and their allowed values (read 2026-12-06):
 * https://www.postgresql.org/docs/17/runtime-config-wal.html (wal_level, archive_*, synchronous_commit)
 * https://www.postgresql.org/docs/17/runtime-config-replication.html (synchronous_standby_names)
 * postgres:17.12 also started with this file as its config_file and reported the same values
 * (research/verify/rto-rpo/verify-config.sh, log: verify-config.log).
 */
const DOCUMENTED: Record<string, (value: string) => boolean> = {
  wal_level: (value) => ["minimal", "replica", "logical"].includes(value),
  archive_mode: (value) => ["on", "off", "always"].includes(value),
  archive_command: (value) => value.includes("%p") && value.includes("%f"),
  archive_timeout: (value) => Number.isInteger(Number(value)) && Number(value) >= 0,
  synchronous_standby_names: (value) => /^(FIRST|ANY) \d+ \(.+\)$/.test(value),
  synchronous_commit: (value) =>
    ["on", "off", "local", "remote_write", "remote_apply"].includes(value),
};

/** `name = value` lines without comments, quotes removed. */
function entries(text: string): Map<string, string> {
  return new Map(
    text
      .split("\n")
      .map((line) => /^([a-z_]+)\s*=\s*(.+?)\s*$/.exec(line.trim()))
      .filter((match) => match !== null)
      .map((match) => [match[1] ?? "", (match[2] ?? "").replace(/^'(.*)'$/, "$1")]),
  );
}

describe("rto-rpo postgresql.conf", () => {
  const found = entries(config);

  it("uses only documented settings with allowed values", () => {
    expect(found.size).toBe(Object.keys(DOCUMENTED).length);
    for (const [name, value] of found) {
      expect(DOCUMENTED[name], name).toBeDefined();
      expect(DOCUMENTED[name]?.(value), `${name} = ${value}`).toBe(true);
    }
  });

  it("archives at least once a minute and keeps a synchronous standby", () => {
    const timeoutMs = Number(found.get("archive_timeout")) * 1000;
    expect(worstCaseRpoMs({ kind: "archive", archiveTimeoutMs: timeoutMs })).toBe(60_000);
    expect(found.get("synchronous_commit")).toBe("on");
    expect(found.get("synchronous_standby_names")).toContain("standby_b");
  });
});
