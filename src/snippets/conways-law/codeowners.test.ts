import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import codeowners from "@/snippets/conways-law/CODEOWNERS?raw";
import { ownerOf, parseRules } from "@/snippets/conways-law/conway";

/*
 * research/verify/conways-law/run.sh copies this file into a scratch repository with the nine
 * function directories of the recorded runs and resolves owners with hmarr/codeowners 1.2.1:
 * the owner of each directory, unowned files with the catch-all line removed, and a broken copy.
 */
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/conways-law/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const rules = parseRules(codeowners);
const dirs = ["catalog", "order", "payment"].flatMap((d) =>
  ["ui", "api", "db"].map((l) => `${d}/${l}`),
);

describe("conways-law CODEOWNERS", () => {
  it("gives each domain, screen to table, to one team", () => {
    for (const dir of dirs) expect(ownerOf(rules, dir), dir).toBe(`@shop/${dir.split("/")[0]}`);
  });

  it("names teams in the form GitHub accepts", () => {
    for (const rule of rules) expect(rule.team, rule.pattern).toMatch(/^@[\w-]+\/[\w-]+$/);
  });

  it("matches what hmarr/codeowners resolved in the recorded run", () => {
    expect(results.get("codeowners")).toBe("1.2.1");
    const resolved = Object.fromEntries(
      (results.get("codeowners_owners") ?? "").split(" ").map((pair) => {
        const [file = "", owner = ""] = pair.split("=");
        return [file.slice(0, file.lastIndexOf("/")), owner];
      }),
    );
    for (const dir of dirs) expect(resolved[dir], dir).toBe(ownerOf(rules, dir));
    expect(results.get("codeowners_unowned_without_catchall")).toBe(
      "exit=0 files=.github/CODEOWNERS",
    );
    expect(results.get("codeowners_broken")).toMatch(/^exit=1 .*invalid owner format 'shop-order'/);
  });

  it("is the file the recorded run checked", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/conways-law/CODEOWNERS"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(results.get("codeowners_sha256"));
  });
});
