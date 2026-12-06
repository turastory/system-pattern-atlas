import { describe, expect, it } from "vitest";

import {
  BACKFILL,
  BATCHES,
  BEFORE_DROP,
  EARLY,
  FULL_NAME_EMPTY_END,
  ONE_STEP,
  ONE_STEP_ROLLING,
  PHASES,
  REPLICAS,
  slotsAt,
  SNIPPET_OUTPUT,
} from "@/entities/pattern/catalog/expand-contract/simulation";
import { canRun, SCHEMAS } from "@/snippets/expand-contract/expandContract";

describe("expand-contract recorded runs", () => {
  it("failed every v1 request after the one-step rename, as canRun predicts", () => {
    expect(ONE_STEP_ROLLING.v1.errors).toBe(ONE_STEP_ROLLING.v1.requests);
    expect(ONE_STEP_ROLLING.v4.errors).toBe(0);
    expect(ONE_STEP.errors).toBe(ONE_STEP_ROLLING.v1.requests);
    expect(canRun(SCHEMAS.renamed, "v1")).toContain("missing column name");
    expect(canRun(SCHEMAS.renamed, "v4")).toBeNull();
    expect(slotsAt(ONE_STEP, 7_000)).toEqual(["v4", "v4", "v4", "v4"]);
  });

  it("failed no request in any phase of expand and contract", () => {
    expect(PHASES.phases.map((p) => p.name)).toEqual([
      "v1",
      "expand",
      "backfill",
      "migrate",
      "rollback",
      "contract",
    ]);
    expect(PHASES.errors).toBe(0);
    expect(PHASES.phases.every((p) => p.errors === 0)).toBe(true);
    for (const version of ["v1", "v2", "v3", "v4"] as const)
      expect(canRun(SCHEMAS.expanded, version)).toBeNull();
    expect(canRun(SCHEMAS.contracted, "v3")).toContain("missing column name");
    expect(FULL_NAME_EMPTY_END).toBe(0);
    expect(BEFORE_DROP.differ).toBeGreaterThan(0);
  });

  it("left rows behind only when v1 still ran during the backfill", () => {
    expect(BACKFILL.late.slots).toEqual(["v2", "v2", "v2", "v2"]);
    expect(BACKFILL.late.after).toEqual({ empty: 0, differ: 0 });
    expect(BACKFILL.early.slots.filter((v) => v === "v1")).toHaveLength(3);
    expect(BACKFILL.early.after.empty + BACKFILL.early.after.differ).toBeGreaterThan(0);
    expect(BACKFILL.early.afterRollout.empty + BACKFILL.early.afterRollout.differ).toBeGreaterThan(
      BACKFILL.early.after.empty + BACKFILL.early.after.differ,
    );
    expect(EARLY.errors).toBe(0);
  });

  it("held locks longest and lagged the replica most with one UPDATE", () => {
    expect(REPLICAS).toBe(1);
    const one = BATCHES.find((b) => b.size === 1_000_000)!;
    const small = BATCHES.find((b) => b.size === 10_000)!;
    expect(one.batches).toBe(1);
    expect(one.over100).toBeGreaterThan(100);
    expect(small.over100).toBe(0);
    expect(one.lagBytes).toBeGreaterThan(5 * small.lagBytes);
    expect(BATCHES.find((b) => b.size === 1_000)!.totalMs).toBeGreaterThan(small.totalMs);
  });

  it("ran the SQL snippet", () => {
    expect(SNIPPET_OUTPUT).toContain("INSERT 0 25000");
    expect(SNIPPET_OUTPUT).toMatch(/DO 0 ALTER TABLE/);
    expect(SNIPPET_OUTPUT).toMatch(/id NO, email NO, full_name NO$/);
  });
});
