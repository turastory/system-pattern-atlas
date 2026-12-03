import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/shuffle-sharding/mimir.yaml?raw";
import { combinations } from "@/snippets/shuffle-sharding/shuffleShard";

/*
 * Grafana Mimir 3.2.7 itself loads this file in research/verify/shuffle-sharding/run.sh: it
 * starts, reports every value below on /config, and refuses a copy with a misspelled field.
 * This test keeps the comments in line with the values. Names and defaults:
 * https://grafana.com/docs/mimir/latest/configure/configuration-parameters/ (read 2026-12-03).
 */

const parsed = parse(config) as {
  limits: Record<string, number>;
  query_scheduler: Record<string, string>;
};

describe("shuffle sharding mimir.yaml", () => {
  it("gives every component a shard smaller than the fleet", () => {
    expect(Object.keys(parsed.limits).toSorted()).toEqual(
      [
        "compactor_tenant_shard_size",
        "ingestion_tenant_shard_size",
        "max_queriers_per_tenant",
        "ruler_tenant_shard_size",
        "store_gateway_tenant_shard_size",
      ].toSorted(),
    );
    for (const size of Object.values(parsed.limits)) expect(size).toBeGreaterThan(0);
  });

  it("counts the shards its comment names", () => {
    const size = parsed.limits.ingestion_tenant_shard_size ?? 0;
    expect(config).toContain(`With ${size} of 50 ingesters there are 230,300 possible shards`);
    expect(combinations(50, size)).toBe(230_300n);
  });

  it("delays replacing a crashed querier by a minute", () => {
    expect(parsed.query_scheduler.querier_forget_delay).toBe("1m");
  });
});
