import { describe, expect, it } from "vitest";

import { LAG_SQL, ReadRouter, readLags, type Db } from "@/snippets/read-replica/readReplica";

/** A primary whose pg_stat_replication returns `rows`. */
const primaryWith = (rows: Record<string, unknown>[]): Db => ({
  query: async (text) => {
    expect(text).toBe(LAG_SQL);
    return { rows };
  },
});
const replica = (name: string) => ({ name, db: { query: async () => ({ rows: [] }) } as Db });

describe("read replica routing", () => {
  it("counts a standby with no WAL left as 0 behind and unknown lag as too far", async () => {
    const lags = await readLags(
      primaryWith([
        { application_name: "r1", replay_lag_ms: null, replay_bytes: "0" },
        { application_name: "r2", replay_lag_ms: "1940.2", replay_bytes: "4096" },
        { application_name: "r3", replay_lag_ms: null, replay_bytes: "4096" },
      ]),
    );
    expect(lags.get("r1")).toBe(0);
    expect(lags.get("r2")).toBe(1940.2);
    expect(lags.get("r3")).toBe(Number.POSITIVE_INFINITY);
  });

  it("alternates replicas within the limit and skips one over it", async () => {
    const rows = [
      { application_name: "r1", replay_lag_ms: "0.4", replay_bytes: "0" },
      { application_name: "r2", replay_lag_ms: "1940.2", replay_bytes: "4096" },
    ];
    const lenient = new ReadRouter(primaryWith(rows), [replica("r1"), replica("r2")], 5_000);
    await lenient.refresh();
    expect([1, 2, 3, 4].map(() => lenient.forRead().name)).toEqual(["r1", "r2", "r1", "r2"]);
    const strict = new ReadRouter(primaryWith(rows), [replica("r1"), replica("r2")], 1_000);
    await strict.refresh();
    expect([1, 2, 3].map(() => strict.forRead().name)).toEqual(["r1", "r1", "r1"]);
  });

  it("reads on the primary when no replica qualifies, and always writes there", async () => {
    const router = new ReadRouter(
      primaryWith([{ application_name: "r2", replay_lag_ms: "2008.5", replay_bytes: "4096" }]),
      [replica("r1"), replica("r2")],
      1_000,
    );
    await router.refresh();
    expect(router.eligible()).toEqual([]);
    expect(router.forRead().name).toBe("primary");
    expect(router.forWrite().name).toBe("primary");
  });
});
