import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/active-passive/patroni.yml?raw";

/*
 * Patroni 4.1.5 itself checks this file in research/verify/active-passive/verify-config.sh
 * (patroni --validate-config against a running etcd), logged to verify-config.log. This test keeps
 * the keys to the documented ones and the timings to Patroni's rule.
 * Dynamic keys and the rule loop_wait + 2 * retry_timeout <= ttl:
 * https://patroni.readthedocs.io/en/latest/dynamic_configuration.html
 * Sections: https://patroni.readthedocs.io/en/latest/yaml_configuration.html (read 2026-12-06).
 */
const DYNAMIC_KEYS = new Set([
  "loop_wait",
  "ttl",
  "retry_timeout",
  "maximum_lag_on_failover",
  "maximum_lag_on_syncnode",
  "max_timelines_history",
  "primary_start_timeout",
  "primary_stop_timeout",
  "synchronous_mode",
  "synchronous_mode_strict",
  "synchronous_node_count",
  "failsafe_mode",
  "postgresql",
  "standby_cluster",
  "member_slots_ttl",
  "slots",
  "ignore_slots",
]);
const TOP_LEVEL_KEYS = new Set([
  "scope",
  "name",
  "namespace",
  "restapi",
  "etcd3",
  "bootstrap",
  "postgresql",
]);

const doc = parse(config);
const dcs = doc.bootstrap.dcs;

describe("patroni.yml", () => {
  it("uses only documented keys", () => {
    for (const key of Object.keys(doc)) expect(TOP_LEVEL_KEYS).toContain(key);
    for (const key of Object.keys(dcs)) expect(DYNAMIC_KEYS).toContain(key);
  });

  it("keeps loop_wait + 2 * retry_timeout within ttl, with Patroni's minimums", () => {
    expect(dcs.loop_wait + 2 * dcs.retry_timeout).toBeLessThanOrEqual(dcs.ttl);
    expect(dcs.ttl).toBeGreaterThanOrEqual(20);
    expect(dcs.loop_wait).toBeGreaterThanOrEqual(1);
    expect(dcs.retry_timeout).toBeGreaterThanOrEqual(3);
  });

  it("bounds the lag of a promotable follower", () => {
    expect(dcs.maximum_lag_on_failover).toBeGreaterThan(0);
  });

  it("passed patroni --validate-config", () => {
    const log = readFileSync(
      resolve(process.cwd(), "evidence/verify/active-passive/verify-config.log"),
      "utf8",
    );
    expect(log).toContain("validate-config: ok");
  });
});
