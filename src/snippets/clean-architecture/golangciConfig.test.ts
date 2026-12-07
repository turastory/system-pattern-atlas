import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/clean-architecture/golangci.yml?raw";

/*
 * research/verify/clean-architecture/run.sh copies this file into the lab module as
 * .golangci.yml and runs golangci-lint 2.15.0 (`config verify`, then `run ./...`) on the clean
 * tree and on two copies with an outward import. depguard settings (rules, files, deny, pkg, desc,
 * list-mode): https://golangci-lint.run/docs/linters/configuration/#depguard
 */
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/clean-architecture/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
type Rule = { "list-mode": string; files: string[]; deny: { pkg: string; desc: string }[] };
const doc = parse(config) as {
  version: string;
  linters: { enable: string[]; settings: { depguard: { rules: Record<string, Rule> } } };
};
const rules = doc.linters.settings.depguard.rules;
const denied = (name: string) => rules[name]?.deny.map((item) => item.pkg) ?? [];

describe("clean-architecture golangci.yml", () => {
  it("is a v2 config with depguard on", () => {
    expect(doc.version).toBe("2");
    expect(doc.linters.enable).toEqual(["depguard"]);
  });

  it("lets each circle import only circles inside it", () => {
    const module = "example.com/tasks/clean";
    expect(denied("entities")).toEqual(
      expect.arrayContaining([`${module}/usecase`, `${module}/adapter`, `${module}/framework`]),
    );
    expect(denied("use-cases")).toEqual(
      expect.arrayContaining([`${module}/adapter`, `${module}/framework`]),
    );
    expect(denied("use-cases")).not.toContain(`${module}/entity`);
    expect(denied("adapters")).toEqual([`${module}/framework`]);
    for (const name of ["entities", "use-cases"])
      expect(denied(name)).toEqual(expect.arrayContaining(["net/http", "database/sql"]));
  });

  it("passed golangci-lint and caught both outward imports the compiler accepted", () => {
    expect(results.get("golangci_lint")).toBe("2.15.0");
    expect(results.get("config_verify")).toBe("ok");
    expect(results.get("lint_clean")).toBe("0 issues.");
    expect(results.get("violation_usecase_imports_gateway_go_build")).toBe("ok");
    expect(results.get("violation_usecase_imports_gateway_lint")).toMatch(
      /not allowed from list 'use-cases'.*\(depguard\)$/,
    );
    expect(results.get("violation_entity_json_tags_go_build")).toBe("ok");
    expect(results.get("violation_entity_json_tags_lint")).toMatch(
      /'encoding\/json' is not allowed from list 'entities'/,
    );
  });
});
