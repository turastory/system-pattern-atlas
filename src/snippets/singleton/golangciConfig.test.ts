import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/singleton/golangci.yml?raw";

/*
 * research/verify/singleton/run.sh checks this file with golangci-lint 2.15.0
 * (`golangci-lint config verify`) and runs it on the lab: the package holding the singleton
 * flag store gets one issue, the package that takes the store as a field gets none. Linter
 * descriptions from the golangci-lint docs
 * (https://golangci-lint.run/docs/linters/configuration/): gochecknoglobals "Check that no
 * global variables exist", gochecknoinits "Checks that no init functions are present in Go
 * code"; issues.max-same-issues and max-issues-per-linter 0 mean no limit.
 */
const doc = parse(config);
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/singleton/results.tsv"),
  "utf8",
);

describe("singleton golangci.yml", () => {
  it("is a golangci-lint v2 config that runs only the global-state linters", () => {
    expect(doc.version).toBe("2");
    expect(doc.linters.default).toBe("none");
    expect(doc.linters.enable).toEqual(["gochecknoglobals", "gochecknoinits"]);
    expect(doc.issues["max-same-issues"]).toBe(0);
    expect(doc.issues["max-issues-per-linter"]).toBe(0);
  });

  it("flagged the singleton and passed the injected package in the recorded run", () => {
    expect(results).toContain("golangci_lint\t2.15.0");
    expect(results).toContain("lint_config_verify\tOK");
    expect(results).toContain("lint_globalflags\texit=1 issues=1");
    expect(results).toContain("lint_injectedcheckout\texit=0 issues=0");
    expect(results).toContain("lint_flags\texit=0 issues=0");
  });
});
