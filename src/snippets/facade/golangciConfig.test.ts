import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/facade/golangci.yml?raw";

/*
 * research/verify/facade/run.sh checks this file with golangci-lint 2.15.0
 * (`golangci-lint config verify`) and runs it on the lab: one issue per subsystem import where
 * the order clients call inventory, payment and shipping themselves, none where they go through
 * orders.Facade. depguard settings from the golangci-lint docs
 * (https://golangci-lint.run/docs/linters/configuration/#depguard): rules with files (globs,
 * "$test", "!" negation) and deny entries matched as string prefixes.
 */
const doc = parse(config);
const results = readFileSync(resolve(process.cwd(), "evidence/verify/facade/results.tsv"), "utf8");

describe("facade golangci.yml", () => {
  it("is a golangci-lint v2 config that runs only depguard", () => {
    expect(doc.version).toBe("2");
    expect(doc.linters.default).toBe("none");
    expect(doc.linters.enable).toEqual(["depguard"]);
    expect(doc.issues["max-same-issues"]).toBe(0);
  });

  it("keeps client code, not tests, away from three subsystems", () => {
    const rule = doc.linters.settings.depguard.rules["order-subsystems"];
    expect(rule.files).toEqual(["**/clients/**/*.go", "!$test"]);
    expect(rule.deny.map((item: { pkg: string }) => item.pkg)).toEqual([
      "example.com/shop/inventory",
      "example.com/shop/payment",
      "example.com/shop/shipping",
    ]);
  });

  it("passed golangci-lint and flagged every direct client in the recorded run", () => {
    expect(results).toContain("golangci_lint\t2.15.0");
    expect(results).toContain("depguard_config_verify\tOK");
    expect(results).toContain("depguard_direct-before\texit=1 issues=12 files=4");
    expect(results).toContain("depguard_facade-before\texit=0 issues=0 files=0");
    expect(results).toContain("depguard_facade-grown\texit=0 issues=0 files=0");
  });
});
