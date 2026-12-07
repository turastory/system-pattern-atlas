import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/state/golangci.yml?raw";

/*
 * research/verify/state/run.sh checks this file with golangci-lint 2.15.0
 * (`golangci-lint config verify`) and runs it on the order lab and on state.go. exhaustive
 * settings from the golangci-lint docs (https://golangci-lint.run/docs/linters/configuration/#exhaustive):
 * check takes switch, mapliteral and typeswitch; default-signifies-exhaustive defaults to false.
 * The analysis reports an expression switch on an enum type that misses a constant
 * (https://pkg.go.dev/github.com/nishanths/exhaustive/passes/exhaustive).
 */
const doc = parse(config);
const results = readFileSync(resolve(process.cwd(), "evidence/verify/state/results.tsv"), "utf8");

describe("state golangci.yml", () => {
  it("is a golangci-lint v2 config that runs only exhaustive, on non-test code", () => {
    expect(doc.version).toBe("2");
    expect(doc.run.tests).toBe(false);
    expect(doc.linters.default).toBe("none");
    expect(doc.linters.enable).toEqual(["exhaustive"]);
    expect(doc.issues["max-same-issues"]).toBe(0);
  });

  it("checks switches and map literals, and a default branch doesn't count", () => {
    const settings = doc.linters.settings.exhaustive;
    expect(settings.check).toEqual(["switch", "mapliteral"]);
    expect(settings["default-signifies-exhaustive"]).toBe(false);
  });

  it("passed golangci-lint and listed the places a new state misses in the recorded run", () => {
    expect(results).toContain("golangci_lint\t2.15.0");
    expect(results).toContain("lint_config_verify\tOK");
    expect(results).toContain(
      "lint_table-constonly\texit=1 issues=4 decls=Event.String,State.IsTerminal,State.String,transitions",
    );
    expect(results).toContain(
      "lint_flags-constonly\texit=1 issues=2 decls=Event.String,Order.Fire",
    );
    expect(results).toContain("lint_table-after\texit=0 issues=0");
    expect(results).toContain("lint_snippet\texit=0 issues=0");
  });
});
