import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/factory-method/golangci.yml?raw";

/*
 * research/verify/factory-method/run.sh checks this file with golangci-lint 2.15.0
 * (`golangci-lint config verify`) and runs it on every lab state. Settings from the
 * golangci-lint reference config (.golangci.reference.yml, v2.15.0): depguard rules with files
 * ("$all" and "!" negation) and deny (pkg, desc, prefix match); exhaustruct_v5 with
 * explicit-mode and enforce-patterns (full type names, including the package path).
 */
const doc = parse(config);
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/factory-method/results.tsv"),
  "utf8",
);

describe("factory-method golangci.yml", () => {
  it("is a golangci-lint v2 config that runs depguard and exhaustruct_v5", () => {
    expect(doc.version).toBe("2");
    expect(doc.linters.default).toBe("none");
    expect(doc.linters.enable).toEqual(["depguard", "exhaustruct_v5"]);
    expect(doc.issues["max-same-issues"]).toBe(0);
  });

  it("keeps the concrete mailers inside the mail package", () => {
    const rule = doc.linters.settings.depguard.rules["mail-products"];
    expect(rule.files).toEqual(["$all", "!**/mail/*.go"]);
    expect(rule.deny).toEqual([{ pkg: "example.com/notify/mail/", desc: expect.any(String) }]);
  });

  it("checks every field of the product literals only", () => {
    const exhaustruct = doc.linters.settings.exhaustruct_v5;
    expect(exhaustruct["explicit-mode"]).toBe(true);
    expect(exhaustruct["enforce-patterns"]).toEqual([".+/mail/(smtp|sendapi)\\.Mailer$"]);
  });

  it("passed golangci-lint and flagged the direct call sites in the recorded run", () => {
    expect(results).toContain("golangci_lint\t2.15.0");
    expect(results).toContain("lint_config_verify\tOK");
    expect(results).toContain("lint_direct-missed\texit=1 depguard=5 exhaustruct=1");
    expect(results).toContain("lint_factory-field\texit=0 depguard=0 exhaustruct=0");
    expect(results).toContain("lint_factory-product\texit=0 depguard=0 exhaustruct=0");
  });
});
