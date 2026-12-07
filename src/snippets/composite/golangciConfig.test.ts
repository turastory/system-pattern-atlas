import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/composite/golangci.yml?raw";

/*
 * research/verify/composite/run.sh checks the same settings with golangci-lint 2.15.0
 * (`golangci-lint config verify`) and runs them on the lab's type-switch variant: no issue before
 * the GiftCard kind is added, one per switch (4) once it is added without new cases, none after
 * the cases are added. gochecksumtype: "Check exhaustiveness of sum type switch statements";
 * default-signifies-exhaustive defaults to true (golangci-lint docs,
 * https://golangci-lint.run/docs/linters/configuration/). The sum type is an interface with an
 * unexported method marked //sumtype:decl (https://github.com/alecthomas/go-check-sumtype).
 */
const doc = parse(config);
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/composite/results.tsv"),
  "utf8",
);

describe("composite golangci.yml", () => {
  it("runs only gochecksumtype and does not let a default clause count as exhaustive", () => {
    expect(doc.version).toBe("2");
    expect(doc.linters.default).toBe("none");
    expect(doc.linters.enable).toEqual(["gochecksumtype"]);
    expect(doc.linters.settings.gochecksumtype["default-signifies-exhaustive"]).toBe(false);
    expect(doc.issues["max-same-issues"]).toBe(0);
  });

  it("reported each switch that missed the new kind in the recorded run", () => {
    expect(results).toContain("golangci_lint\t2.15.0");
    expect(results).toContain("lint_config_verify\tOK");
    expect(results).toContain("lint_before\texit=0 issues=0");
    expect(results).toContain(
      "lint_kind\texit=1 issues=4 files=count.go,price.go,render.go,weight.go",
    );
    expect(results).toContain("lint_kindfix\texit=0 issues=0");
  });
});
