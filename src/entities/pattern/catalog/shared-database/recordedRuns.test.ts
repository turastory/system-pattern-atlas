import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/shared-database/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/shared-database/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const [key, ...rest] = line.split("\t");
      return [key!, rest.join("\t")] as const;
    }),
);
const value = (key: string): string => {
  const row = rows.get(key);
  if (row === undefined) throw new Error(`no row ${key}`);
  return row;
};
/** "a=1 b=x" by name, as strings; the last field may hold spaces. */
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    value(key)
      .split(/ (?=[a-z_0-9]+=)/)
      .map((pair) => {
        const at = pair.indexOf("=");
        return [pair.slice(0, at), pair.slice(at + 1)];
      }),
  );
const num = (key: string, field: string) => Number(fields(key)[field]);

describe("shared-database recorded runs match results.tsv", () => {
  it("records the date, versions, machine and checks", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("sqlite")).toBe(RECORDED.sqlite);
    expect(value("node")).toBe(RECORDED.node);
    expect(value("go")).toBe(RECORDED.go);
    expect(value("cpu")).toBe(RECORDED.cpu);
    expect(value("sqlite_tests")).toBe("PASS");
    expect(value("lint_go_test")).toBe("count=10 cpu=1,2,4 PASS");
    expect(num("sd_data", "customers")).toBe(RECORDED.data.customers);
    expect(num("sd_data", "orders")).toBe(RECORDED.data.orders);
  });

  it("copies the rename and the type change", () => {
    expect(num("sd_rename", "queries")).toBe(RECORDED.rename.queries);
    expect(num("sd_rename", "failed")).toBe(RECORDED.rename.failed);
    expect(num("sd_rename", "other_teams_failed")).toBe(RECORDED.rename.otherTeamsFailed);
    expect(fields("sd_rename").error).toBe(RECORDED.rename.error);
    expect(num("sd_type_change", "failed")).toBe(RECORDED.typeChange.failed);
    expect(num("sd_type_change", "changed")).toBe(RECORDED.typeChange.changed);
    expect(num("sd_type_change", "other_teams_changed")).toBe(
      RECORDED.typeChange.otherTeamsChanged,
    );
    expect(num("sd_type_change", "big_accounts_before")).toBe(
      RECORDED.typeChange.bigAccountsBefore,
    );
    expect(num("sd_type_change", "big_accounts_after")).toBe(RECORDED.typeChange.bigAccountsAfter);
    expect(num("sd_credit_check", "customer")).toBe(RECORDED.creditCheck.customer);
    expect(num("sd_credit_check", "limit_cents")).toBe(RECORDED.creditCheck.limitCents);
    expect(num("sd_credit_check", "cents")).toBe(RECORDED.creditCheck.cents);
    expect(num("sd_credit_check", "rows_before")).toBe(RECORDED.creditCheck.rowsBefore);
    expect(num("sd_credit_check", "rows_after")).toBe(RECORDED.creditCheck.rowsAfter);
  });

  it("copies the lock contention, the per-service run and the lint", () => {
    expect(num("sd_lock_shared", "attempts")).toBe(RECORDED.lock.attempts);
    expect(num("sd_lock_shared", "busy")).toBe(RECORDED.lock.busyShared);
    expect(num("sd_lock_shared", "timeout50_median_wait_ms")).toBe(RECORDED.lock.waitMs);
    expect(num("sd_lock_per_service", "busy")).toBe(RECORDED.lock.busyPerService);
    expect(num("sd_per_service", "receipts")).toBe(RECORDED.perService.receipts);
    expect(num("sd_per_service", "credit_checks")).toBe(RECORDED.perService.creditChecks);
    expect(num("sd_per_service", "migrations")).toBe(RECORDED.perService.migrations);
    expect(num("sd_per_service", "order_service_failed")).toBe(RECORDED.perService.failed);
    expect(num("sd_per_service", "order_service_changed")).toBe(RECORDED.perService.changed);
    expect(num("sd_lint", "queries")).toBe(RECORDED.lint.queries);
    expect(num("sd_lint", "cross_team")).toBe(RECORDED.lint.crossTeam);
    expect(fields("sd_lint").names!.split(",")).toEqual(RECORDED.lint.names);
  });
});
