import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  RECORDED,
  STEPS,
  type PullRequestRun,
} from "@/entities/pattern/catalog/code-review/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/code-review/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)] as const;
    }),
);

const expected = (run: PullRequestRun) => {
  const added = run.files.reduce((sum, d) => sum + d.added, 0);
  const removed = run.files.reduce((sum, d) => sum + d.removed, 0);
  const list = run.files.map((d) => `${d.file}:+${d.added}-${d.removed}`).join(",");
  return `files=${run.files.length} added=${added} removed=${removed} owners=${run.owners.join(",")} test=${run.test} list=${list}`;
};
const owned = (run: PullRequestRun) => run.files.map((d) => `${d.file}:${d.owner}`).join(",");

describe("code-review recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(results.get("date")).toBe(RECORDED.date);
    expect(results.get("go")).toBe(RECORDED.go);
    expect(results.get("git")).toBe(RECORDED.git);
    expect(results.get("cpu")).toBe(RECORDED.cpu);
    expect(results.get("codeowners")).toBe(RECORDED.codeowners);
    expect(results.get("ajv")).toBe(RECORDED.ajv);
  });

  it("records the big pull request and the five small ones", () => {
    expect(results.get("pr_big")).toBe(expected(RECORDED.big));
    expect(results.get("pr_big_owned")).toBe(owned(RECORDED.big));
    for (const step of STEPS) {
      expect(results.get(`pr_${step}`), step).toBe(expected(RECORDED.small[step]));
      expect(results.get(`pr_${step}_owned`), step).toBe(owned(RECORDED.small[step]));
    }
    expect(results.get("same_tree")).toBe(RECORDED.sameTree ? "yes" : "no");
  });

  it("records the CODEOWNERS and ruleset checks", () => {
    expect(results.get("unowned_files")).toBe(String(RECORDED.unownedFiles));
    expect(results.get("parse_broken")).toBe(`exit=1 out=${RECORDED.brokenOwner}`);
    expect(results.get("openapi_commit")).toBe(RECORDED.ruleset.openapiCommit);
    expect(results.get("openapi_operation")).toBe(RECORDED.ruleset.operation);
    expect(results.get("ruleset_errors")).toBe(RECORDED.ruleset.errors);
    expect(results.get("ruleset_typo_errors")).toBe(RECORDED.ruleset.typo);
    expect(results.get("ruleset_wrong_type_errors")).toBe(RECORDED.ruleset.wrongType);
    expect(results.get("ruleset_suite")).toBe("PASS");
  });
});
