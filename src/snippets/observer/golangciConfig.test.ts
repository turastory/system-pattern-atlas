import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/observer/golangci.yml?raw";

/*
 * research/verify/observer/run.sh checks this file with golangci-lint 2.15.0
 * (`golangci-lint config verify`) and runs it on the lab: one issue per subscriber import in
 * orders where orders calls its dependents itself, none where they subscribe. depguard settings
 * from the golangci-lint docs (https://golangci-lint.run/docs/linters/configuration/#depguard):
 * rules with files (globs, "$test", "!" negation) and deny entries matched as string prefixes.
 */
const doc = parse(config);
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/observer/results.tsv"),
  "utf8",
);

describe("observer golangci.yml", () => {
  it("is a golangci-lint v2 config that runs only depguard", () => {
    expect(doc.version).toBe("2");
    expect(doc.linters.default).toBe("none");
    expect(doc.linters.enable).toEqual(["depguard"]);
    expect(doc.issues["max-same-issues"]).toBe(0);
  });

  it("keeps the orders package, not its tests, from importing subscribers", () => {
    const rule = doc.linters.settings.depguard.rules["subject-knows-no-subscribers"];
    expect(rule.files).toEqual(["**/orders/*.go", "!$test"]);
    expect(rule.deny.map((item: { pkg: string }) => item.pkg)).toEqual([
      "example.com/shop/email",
      "example.com/shop/analytics",
      "example.com/shop/loyalty",
      "example.com/shop/invoice",
    ]);
  });

  it("passed golangci-lint and flagged every direct import in the recorded run", () => {
    expect(results).toContain("golangci_lint\t2.15.0");
    expect(results).toContain("depguard_config_verify\tOK");
    expect(results).toContain("depguard_direct-before\texit=1 issues=3");
    expect(results).toContain("depguard_direct-after\texit=1 issues=4");
    expect(results).toContain("depguard_observer-after\texit=0 issues=0");
  });
});
