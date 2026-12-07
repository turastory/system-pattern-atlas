import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/decorator/golangci.yml?raw";

/*
 * research/verify/decorator/run.sh checks this file with golangci-lint 2.15.0
 * (`golangci-lint config verify`) and runs it on the lab: 0 issues where every call goes through
 * the decorated client, 2 where one file calls http.Get and DefaultClient (under a renamed
 * import). With analyze-types off the same file gave 0 issues. forbidigo settings from the
 * golangci-lint docs (https://golangci-lint.run/docs/linters/configuration/#forbidigo): forbid
 * entries with pattern, pkg and msg; pkg depends on analyze-types.
 */
const doc = parse(config);
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/decorator/results.tsv"),
  "utf8",
);

describe("decorator golangci.yml", () => {
  it("is a golangci-lint v2 config that runs only forbidigo with type information", () => {
    expect(doc.version).toBe("2");
    expect(doc.linters.default).toBe("none");
    expect(doc.linters.enable).toEqual(["forbidigo"]);
    expect(doc.linters.settings.forbidigo["analyze-types"]).toBe(true);
    expect(doc.issues["max-same-issues"]).toBe(0);
  });

  it("forbids the net/http helpers and DefaultClient that skip the chain", () => {
    const forbid = doc.linters.settings.forbidigo.forbid as { pattern: string; pkg: string }[];
    expect(forbid.map((rule) => rule.pkg)).toEqual(["^net/http$", "^net/http$"]);
    const matches = (name: string) => forbid.some((rule) => new RegExp(rule.pattern).test(name));
    for (const name of [
      "http.Get",
      "http.Post",
      "http.Head",
      "http.PostForm",
      "http.DefaultClient",
    ])
      expect(matches(name), name).toBe(true);
    for (const name of ["http.NewRequest", "http.DefaultTransport", "http.Client"])
      expect(matches(name), name).toBe(false);
  });

  it("passed golangci-lint and flagged both bypasses in the recorded run", () => {
    expect(results).toContain("golangci_lint\t2.15.0");
    expect(results).toContain("forbidigo_config_verify\tOK");
    expect(results).toContain("forbidigo_ok\texit=0 issues=0");
    expect(results).toContain("forbidigo_bypass\texit=1 issues=2");
    expect(results).toContain("forbidigo_bypass-notypes\texit=0 issues=0");
  });
});
