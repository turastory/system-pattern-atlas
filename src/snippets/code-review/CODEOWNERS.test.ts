import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import codeowners from "@/snippets/code-review/CODEOWNERS?raw";
import { parseCodeowners } from "@/snippets/code-review/review";

/*
 * research/verify/code-review/run.sh copies this file into the lab repository as
 * .github/CODEOWNERS (it checks the two are equal) and resolves owners with hmarr/codeowners
 * 1.2.1. GitHub skips a line with invalid syntax; the run also shows the parser rejecting an owner
 * without @ or an email.
 */
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/code-review/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);

describe("CODEOWNERS", () => {
  const rules = parseCodeowners(codeowners);

  it("starts with a default owner so no file is unowned", () => {
    expect(rules[0]).toEqual({ pattern: "*", owners: ["@shop/leads"] });
    expect(results.get("unowned_files")).toBe("0");
  });

  it("names a team for every path, in the forms GitHub accepts", () => {
    for (const rule of rules) {
      expect(rule.owners.length, rule.pattern).toBeGreaterThan(0);
      for (const owner of rule.owners) expect(owner).toMatch(/^@[\w-]+(\/[\w-]+)?$/);
    }
  });

  it("avoids the gitignore forms GitHub documents as not working", () => {
    for (const rule of rules) expect(rule.pattern).not.toMatch(/^[!\\]|\[/);
  });

  it("was parsed by hmarr/codeowners, which rejects an owner without @", () => {
    expect(results.get("codeowners")).toBe("1.2.1");
    expect(results.get("parse_broken")).toMatch(/^exit=1 out=.*invalid owner format 'shop-web'/);
  });
});
