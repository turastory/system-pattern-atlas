import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED, TESTS } from "@/entities/pattern/catalog/singleton/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/singleton/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    (meta[key] ?? "")
      .split(" ")
      .filter((pair) => pair.includes("="))
      .map((pair) => {
        const eq = pair.indexOf("=");
        return [pair.slice(0, eq), pair.slice(eq + 1)];
      }),
  );

describe("singleton recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.golangci_lint).toBe(RECORDED.golangciLint);
  });

  it("copies the connection counts", () => {
    const row = fields("conns");
    expect(Number(row.requests)).toBe(RECORDED.conns.requests);
    expect(Number(row.per_request_conns)).toBe(RECORDED.conns.perRequest);
    expect(Number(row.shared_conns)).toBe(RECORDED.conns.shared);
  });

  it("copies the lazy-init trials and the race detector runs", () => {
    for (const variant of ["lazy", "once"] as const) {
      const row = fields(`trials_${variant}`);
      const want = RECORDED.trials[variant];
      expect(Number(row.gomaxprocs)).toBe(RECORDED.trials.gomaxprocs);
      expect(Number(row.goroutines)).toBe(RECORDED.trials.goroutines);
      expect(Number(row.trials)).toBe(want.trials);
      expect(Number(row.trials_built_more_than_once)).toBe(want.builtMoreThanOnce);
      expect(Number(row.max_built)).toBe(want.maxBuilt);
      expect(Number(row.max_distinct_seen)).toBe(want.maxDistinct);
      const race = fields(`race_${variant}`);
      expect(Number(race.exit)).toBe(RECORDED.race[variant].exit);
      expect(Number(race.data_race_reports)).toBe(RECORDED.race[variant].reports);
    }
  });

  it("copies the test-order runs", () => {
    for (const test of TESTS) expect(meta[`alone_${test}`]).toBe(RECORDED.order.alone[test]);
    const { together, shuffle } = RECORDED.order;
    expect(meta.together_globalcheckout).toBe(
      `${together.global.result} failed_tests=${together.global.failed}`,
    );
    expect(meta.together_injectedcheckout).toBe(
      `${together.injected.result} failed_tests=${together.injected.failed}`,
    );
    for (const [pkg, key] of [
      ["globalcheckout", "global"],
      ["injectedcheckout", "injected"],
    ] as const) {
      const row = fields(`shuffle_${pkg}`);
      expect(row.seeds).toBe(`1-${RECORDED.order.seeds}`);
      expect(Number(row.pass)).toBe(shuffle[key].pass);
      expect(Number(row.fail)).toBe(shuffle[key].fail);
      expect(row.failing_seeds).toBe(shuffle[key].failingSeeds.join(",") || "none");
    }
  });

  it("copies the lint runs", () => {
    expect(meta.lint_config_verify).toBe("OK");
    for (const [pkg, issues] of Object.entries(RECORDED.lint))
      expect(fields(`lint_${pkg}`).issues, pkg).toBe(String(issues));
  });
});
