import { describe, expect, it } from "vitest";

import config from "@/snippets/linearizability/postgresql.conf?raw";

/**
 * Allowed values of synchronous_commit from the PostgreSQL 17 docs, 19.5.1 Settings:
 * https://www.postgresql.org/docs/17/runtime-config-wal.html (read 2026-12-04).
 * synchronous_standby_names is free-form (a standby list), from 19.6.2 Primary Server:
 * https://www.postgresql.org/docs/17/runtime-config-replication.html
 * The file itself was also loaded by postgres:17.12 in Docker
 * (research/verify/linearizability/verify-config.sh), and the same two settings ran the
 * remote-apply cases of research/verify/linearizability/run-postgres.sh.
 */
const SYNCHRONOUS_COMMIT = ["remote_apply", "on", "remote_write", "local", "off"];

/** `name = value` lines, without comments. */
function entries(text: string): Map<string, string> {
  return new Map(
    text
      .split("\n")
      .map((line) => /^([a-z_]+)\s*=\s*'?([^'#]*?)'?\s*$/.exec(line.trim()))
      .filter((match) => match !== null)
      .map((match) => [match[1] ?? "", match[2] ?? ""]),
  );
}

describe("linearizability postgresql.conf", () => {
  const found = entries(config);

  it("sets only the two settings, with a documented synchronous_commit value", () => {
    expect([...found.keys()].sort()).toEqual(["synchronous_commit", "synchronous_standby_names"]);
    expect(SYNCHRONOUS_COMMIT).toContain(found.get("synchronous_commit"));
  });

  it("waits for replay on a named standby", () => {
    expect(found.get("synchronous_commit")).toBe("remote_apply");
    // With an empty list remote_apply only waits for the local flush, like on.
    expect(found.get("synchronous_standby_names")).toBe("replica1");
  });
});
