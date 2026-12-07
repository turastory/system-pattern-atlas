import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/adapter/golangci.yml?raw";

/*
 * research/verify/adapter/run.sh checks this file with golangci-lint 2.15.0
 * (`golangci-lint config verify`) and runs it on the lab: 0 issues where only the payments
 * package imports the SDK, one issue per file where checkout imports it directly. This test keeps
 * the file in line with that run. depguard settings from the golangci-lint docs
 * (https://golangci-lint.run/docs/linters/configuration/#depguard): rules with files (including
 * "$all" and "!" negation) and deny (pkg, desc); issues.max-same-issues 0 means no limit.
 */
const doc = parse(config);
const results = readFileSync(resolve(process.cwd(), "evidence/verify/adapter/results.tsv"), "utf8");

describe("adapter golangci.yml", () => {
  it("is a golangci-lint v2 config that runs only depguard", () => {
    expect(doc.version).toBe("2");
    expect(doc.linters.default).toBe("none");
    expect(doc.linters.enable).toEqual(["depguard"]);
    expect(doc.issues["max-same-issues"]).toBe(0);
  });

  it("denies the SDK everywhere except the payments package", () => {
    const rule = doc.linters.settings.depguard.rules["payment-sdk"];
    expect(rule.files).toEqual(["$all", "!**/payments/*.go"]);
    expect(rule.deny).toEqual([{ pkg: "example.com/paysdk", desc: expect.any(String) }]);
  });

  it("passed golangci-lint and flagged every direct importer in the recorded run", () => {
    expect(results).toContain("golangci_lint\t2.15.0");
    expect(results).toContain("depguard_config_verify\tOK");
    expect(results).toContain("depguard_adapted-before\texit=0 issues=0");
    expect(results).toContain("depguard_adapted-after\texit=0 issues=0");
    expect(results).toContain("depguard_direct-before\texit=1 issues=5");
  });
});
