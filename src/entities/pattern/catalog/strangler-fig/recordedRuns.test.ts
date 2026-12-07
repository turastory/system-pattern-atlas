import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/strangler-fig/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/strangler-fig/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
/** "requests=1000 errors=0 ..." as a record of numbers. */
const fields = (key: string): Record<string, number> =>
  Object.fromEntries(
    (meta[key] ?? "")
      .split(" ")
      .filter((pair) => /^[a-z_]+=[0-9.]+$/.test(pair))
      .map((pair) => {
        const eq = pair.indexOf("=");
        return [pair.slice(0, eq), Number(pair.slice(eq + 1))];
      }),
  );

describe("strangler-fig recorded runs match results.tsv", () => {
  it("records the date, versions and a valid facade config", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.nginx_version).toBe(RECORDED.nginxVersion);
    expect(meta.postgres_version).toBe(RECORDED.postgresVersion);
    expect(meta.nginx_t).toBe("test is successful");
  });

  it("moves the share of the mix step by step without errors", () => {
    for (const row of RECORDED.steps) {
      const got = fields(`step${row.step}`);
      expect(got.share_modern_pct, `step ${row.step}`).toBe(row.sharePct);
      expect(got.errors, `step ${row.step}`).toBe(row.errors);
    }
  });

  it("finds the rounding difference by comparing both systems", () => {
    const { compare } = RECORDED;
    expect(fields("compare_floor")).toMatchObject({
      compared: compare.compared,
      differ: compare.differFloor,
    });
    expect(meta.compare_floor).toContain(`"total":"${compare.example.legacy}"`);
    expect(meta.compare_floor).toContain(`"total":"${compare.example.modern}"`);
    expect(fields("compare_halfup")).toMatchObject({ differ: compare.differHalfUp });
  });

  it("counts the order_count the new system's writes missed", () => {
    const { drift } = RECORDED;
    expect(fields("drift_step2").drift).toBe(drift.step2);
    expect(fields("drift_step3").drift).toBe(drift.step3);
    expect(fields("step3").posts_modern).toBe(drift.step3);
    expect(fields("drift_after_rollback").drift).toBe(drift.afterRollback);
    expect(fields("drift_end").drift).toBe(drift.end);
  });

  it("flips the write route back with no failed request", () => {
    const { rollback, drift } = RECORDED;
    expect(fields("rollback_during_traffic")).toMatchObject({
      requests: rollback.requests,
      errors: rollback.errors,
      posts_modern: rollback.postsModern,
      posts_legacy: rollback.postsLegacy,
    });
    expect(drift.afterRollback).toBe(drift.step3 + rollback.postsModern);
  });
});
