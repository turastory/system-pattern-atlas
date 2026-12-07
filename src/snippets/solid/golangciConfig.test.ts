import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/solid/golangci.yml?raw";

/*
 * research/verify/solid/run.mjs copies this file into the lab module as .golangci.yml and runs
 * golangci-lint 2.15.0 (`config verify`, then `run ./...`). Settings: interfacebloat `max`
 * (default 10) and depguard rules, files, deny, pkg, desc, list-mode:
 * https://golangci-lint.run/docs/linters/configuration/
 */
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/solid/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
type Rule = { "list-mode": string; files: string[]; deny: { pkg: string; desc: string }[] };
const doc = parse(config) as {
  version: string;
  linters: {
    default: string;
    enable: string[];
    settings: { interfacebloat: { max: number }; depguard: { rules: Record<string, Rule> } };
  };
};

describe("solid golangci.yml", () => {
  it("is a v2 config with only interfacebloat and depguard on", () => {
    expect(doc.version).toBe("2");
    expect(doc.linters.default).toBe("none");
    expect(doc.linters.enable).toEqual(["interfacebloat", "depguard"]);
    expect(doc.linters.settings.interfacebloat.max).toBe(4);
  });

  it("keeps mail details out of the billing policy", () => {
    const rule = doc.linters.settings.depguard.rules["billing-policy"];
    expect(rule?.files).toEqual(["**/billing/*.go"]);
    expect(rule?.deny.map((item) => item.pkg)).toEqual(["net/smtp", "example.com/solid/mail"]);
  });

  it("passed golangci-lint and flagged the fat interface and the direct import only", () => {
    expect(results.get("golangci_lint")).toBe("2.15.0");
    expect(results.get("lint_config_verify")).toBe("ok");
    expect(results.get("lint_issues")).toBe("2");
    expect(results.get("lint_interfacebloat")).toMatch(
      /^isp\/fat\/storage\.go:\d+:\d+: the interface has more than 4 methods: 8 \(interfacebloat\)$/,
    );
    expect(results.get("lint_depguard")).toMatch(
      /^dip\/direct\/billing\/billing\.go:.*is not allowed from list 'billing-policy'/,
    );
  });
});
