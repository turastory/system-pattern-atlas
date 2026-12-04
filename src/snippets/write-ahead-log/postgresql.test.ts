import { describe, expect, it } from "vitest";

import config from "@/snippets/write-ahead-log/postgresql.conf?raw";

/**
 * Settings from the PostgreSQL 17 docs, 19.5 Write Ahead Log
 * (https://www.postgresql.org/docs/17/runtime-config-wal.html) and 19.8.3 What to Log
 * (https://www.postgresql.org/docs/17/runtime-config-logging.html), read 2026-12-04. The file
 * itself was loaded by postgres:17.12 in Docker (research/verify/write-ahead-log/verify-config.sh).
 */
const DOCUMENTED: Record<string, readonly string[] | RegExp> = {
  wal_level: ["minimal", "replica", "logical"],
  fsync: ["on", "off"],
  synchronous_commit: ["remote_apply", "on", "remote_write", "local", "off"],
  wal_writer_delay: /^\d+(ms|s|min)?$/,
  full_page_writes: ["on", "off"],
  checkpoint_timeout: /^\d+(s|min|h)?$/,
  max_wal_size: /^\d+(kB|MB|GB|TB)?$/,
  checkpoint_completion_target: /^(0(\.\d+)?|1(\.0+)?)$/,
  log_checkpoints: ["on", "off"],
};

function entries(text: string): [string, string][] {
  return text
    .split("\n")
    .map((line) => /^([a-z_]+)\s*=\s*(\S+)\s*$/.exec(line.trim()))
    .filter((match) => match !== null)
    .map((match) => [match[1] ?? "", (match[2] ?? "").replace(/^'(.*)'$/, "$1")]);
}

describe("write-ahead-log postgresql.conf", () => {
  const found = Object.fromEntries(entries(config));

  it("sets only documented settings with documented values", () => {
    expect(Object.keys(found).toSorted()).toEqual(Object.keys(DOCUMENTED).toSorted());
    for (const [name, value] of Object.entries(found)) {
      const rule = DOCUMENTED[name];
      if (Array.isArray(rule)) expect(rule, name).toContain(value);
      else expect(value, name).toMatch(rule as RegExp);
    }
  });

  it("keeps commits durable: fsync, synchronous_commit and full_page_writes on", () => {
    expect(found).toMatchObject({ fsync: "on", synchronous_commit: "on", full_page_writes: "on" });
  });
});
