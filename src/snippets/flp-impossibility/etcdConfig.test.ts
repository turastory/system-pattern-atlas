import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/flp-impossibility/etcd.conf.yml?raw";

/*
 * research/verify/flp-impossibility/run.sh loads this file with etcd v3.6.6's own
 * embed.ConfigFromFile and runs Config.Validate inside go test, then does the same with four
 * changed copies. etcd's checks (server/embed/config.go): heartbeat-interval and
 * election-timeout above 0, election-timeout at least 5 heartbeats and at most 50000 ms.
 * Tuning guidance: https://etcd.io/docs/v3.6/tuning/
 */
const results = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/flp-impossibility/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => [line.slice(0, line.indexOf("\t")), line.slice(line.indexOf("\t") + 1)]),
);
const doc = parse(config) as Record<string, unknown>;

describe("flp-impossibility etcd.conf.yml", () => {
  it("sets the timing etcd's Raft relies on to make progress", () => {
    expect(doc["heartbeat-interval"]).toBe(100);
    expect(doc["election-timeout"]).toBe(1000);
    expect(String(doc["initial-cluster"]).split(",")).toHaveLength(3);
  });

  it("passed etcd's own validation in the recorded run", () => {
    expect(results.etcd).toBe("v3.6.6");
    expect(results.etcd_snippet).toBe("valid=true heartbeat_ms=100 election_ms=1000");
  });

  it("was refused by etcd when the timeout broke its rules", () => {
    for (const name of ["election_under_5_heartbeats", "election_over_max", "heartbeat_zero"])
      expect(results[`etcd_${name}`], name).toMatch(/^valid=false /);
    // A misspelled key is not an error: etcd ignores it and keeps the default.
    expect(results.etcd_typo_key).toMatch(/^valid=true heartbeat_ms=100 election_ms=1000 /);
  });
});
