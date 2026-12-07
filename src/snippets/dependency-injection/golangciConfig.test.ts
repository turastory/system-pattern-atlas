import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/dependency-injection/golangci.yml?raw";

/*
 * research/verify/dependency-injection/run.sh copies this file into the Go lab module as
 * .golangci.yml and runs golangci-lint 2.15.0 (`config verify`, then `run`) on the package that
 * builds its own dependencies and on the injected package with its composition root.
 * forbidigo settings (forbid, pattern, msg, analyze-types) and exclusions rules:
 * https://golangci-lint.run/docs/linters/configuration/#forbidigo
 */
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/dependency-injection/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const doc = parse(config) as {
  version: string;
  linters: {
    default: string;
    enable: string[];
    settings: {
      forbidigo: { "analyze-types": boolean; forbid: { pattern: string; msg: string }[] };
    };
    exclusions: { rules: { path: string; linters: string[] }[] };
  };
};

describe("dependency-injection golangci.yml", () => {
  it("is a v2 config with only forbidigo on", () => {
    expect(doc.version).toBe("2");
    expect(doc.linters.default).toBe("none");
    expect(doc.linters.enable).toEqual(["forbidigo"]);
    expect(doc.linters.settings.forbidigo["analyze-types"]).toBe(true);
  });

  it("forbids reading the clock, the environment and the network outside cmd/ and tests", () => {
    const patterns = doc.linters.settings.forbidigo.forbid.map((item) => new RegExp(item.pattern));
    for (const call of ["time.Now", "os.Getenv", "os.LookupEnv", "http.Post", "http.DefaultClient"])
      expect(
        patterns.some((pattern) => pattern.test(call)),
        call,
      ).toBe(true);
    expect(patterns.some((pattern) => pattern.test("time.Date"))).toBe(false);
    expect(doc.linters.exclusions.rules.map((rule) => rule.path)).toEqual(["^cmd/", "_test\\.go$"]);
  });

  it("flagged the hidden dependencies and passed the injected code in the recorded run", () => {
    expect(results.get("golangci_lint")).toBe("2.15.0");
    expect(results.get("lint_config_verify")).toBe("ok");
    expect(results.get("lint_injected_and_root")).toBe("0 issues.");
    expect(results.get("lint_hidden_issues")).toBe("3");
    expect(results.get("lint_hidden")).toMatch(/time\.Now/);
    expect(results.get("lint_hidden")).toMatch(/os\.Getenv/);
    expect(results.get("lint_hidden")).toMatch(/http\.Post/);
  });
});
