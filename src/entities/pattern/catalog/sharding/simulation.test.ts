import { describe, expect, it } from "vitest";

import {
  HASH,
  HOT_TENANT,
  NEW_USERS,
  QUERIES,
  RANGE,
  RESHARD,
  SLOW_QUERIES,
  SNIPPET_OUTPUT,
  USERS,
} from "@/entities/pattern/catalog/sharding/simulation";

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b);

describe("sharding recorded runs", () => {
  it("puts every new id on the last range shard and spreads them with hashing", () => {
    expect(sum(RANGE.rows)).toBe(USERS);
    expect(RANGE.newWrites).toEqual([0, 0, 0, NEW_USERS]);
    expect(sum(HASH.newWrites)).toBe(NEW_USERS);
    expect(HASH.newMaxOverMean).toBeLessThan(1.05);
  });

  it("piles a big tenant's orders on one shard", () => {
    expect(HOT_TENANT.writes[HOT_TENANT.shard]).toBe(Math.max(...HOT_TENANT.writes));
    expect(HOT_TENANT.maxOverMean).toBeGreaterThan(2);
  });

  it("asks one shard with the key and all four without it, and waits for the slowest", () => {
    expect(QUERIES.map((run) => run.shardsAsked)).toEqual([1, 4, 1, 4]);
    const allNewest = QUERIES.find((run) => run.name === "all-newest")!;
    expect([allNewest.rowsFetched, allNewest.rowsKept]).toEqual([80, 20]);
    const slowEmail = SLOW_QUERIES.find((run) => run.name === "by-email")!;
    const slowId = SLOW_QUERIES.find((run) => run.name === "by-id")!;
    expect(slowEmail.medianMs).toBeGreaterThan(20);
    expect(slowId.medianMs).toBeLessThan(10);
    expect(slowId.p95Ms).toBeGreaterThan(20);
  });

  it("moves most rows with mod N and about a fifth with a ring or logical shards", () => {
    const [modulo, ring, logical] = RESHARD;
    expect(modulo!.movedFraction).toBeGreaterThan(0.75);
    expect(ring!.movedFraction).toBeLessThan(0.25);
    expect(logical!.movedFraction).toBeLessThan(0.25);
    for (const run of RESHARD) expect(sum(run.after)).toBe(USERS);
  });

  it("routes by partition in the SQL snippet", () => {
    expect(SNIPPET_OUTPUT).toContain("Foreign Scan on users_");
    expect(SNIPPET_OUTPUT.match(/Async Foreign Scan/g)).toHaveLength(4);
  });
});
