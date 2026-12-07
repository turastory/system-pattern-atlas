import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/fail-fast/golangci.yml?raw";

/*
 * research/verify/fail-fast/run.sh checks this file with golangci-lint 2.15.0
 * (`golangci-lint config verify`) and runs it on the lab: 6 issues in the package that drops
 * every error, 0 in the one that returns them, and 2 on the first package with errcheck's
 * default settings, which skip `_` assignments and type assertions. Settings from the
 * golangci-lint docs (https://golangci-lint.run/docs/linters/configuration/#errcheck).
 */
const doc = parse(config);
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/fail-fast/results.tsv"),
  "utf8",
);

describe("fail-fast golangci.yml", () => {
  it("is a golangci-lint v2 config that runs only errcheck", () => {
    expect(doc.version).toBe("2");
    expect(doc.linters.default).toBe("none");
    expect(doc.linters.enable).toEqual(["errcheck"]);
    expect(doc.issues["max-same-issues"]).toBe(0);
  });

  it("also reports blank assignments and unchecked type assertions", () => {
    expect(doc.linters.settings.errcheck).toEqual({
      "check-blank": true,
      "check-type-assertions": true,
    });
  });

  it("passed config verify and reported every dropped error in the recorded run", () => {
    expect(results).toContain("golangci_lint\t2.15.0");
    expect(results).toContain("errcheck_config_verify\tOK");
    expect(results).toMatch(/errcheck_dropped\texit=1 issues=6 /);
    expect(results).toContain("errcheck_checked\texit=0 issues=0");
    expect(results).toMatch(/errcheck_dropped-defaults\texit=1 issues=2 /);
  });
});
