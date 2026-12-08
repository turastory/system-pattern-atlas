import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import { MAX_AGE_HOURS } from "@/snippets/trunk-based-development/branches";
import workflow from "@/snippets/trunk-based-development/branch-age.yml?raw";

/*
 * research/verify/trunk-based-development/run.sh checks this file with actionlint 1.7.7 and runs
 * its run: step on every branch of the recorded git histories before it merges, with NOW set to
 * the merge time. actions/checkout fetches one commit by default; fetch-depth: 0 fetches all
 * history (https://github.com/actions/checkout).
 */
interface Step {
  readonly uses?: string;
  readonly with?: Record<string, unknown>;
  readonly run?: string;
  readonly env?: Record<string, string>;
}
const doc = parse(workflow) as {
  on: Record<string, unknown>;
  permissions: Record<string, string>;
  env: Record<string, number>;
  jobs: Record<string, { "timeout-minutes": number; steps: readonly Step[] }>;
};
const results = new Map(
  readFileSync(
    resolve(process.cwd(), "evidence/verify/trunk-based-development/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);

describe("trunk-based-development branch-age.yml", () => {
  it("checks pull requests into main with read-only permissions", () => {
    expect(doc.on).toEqual({ pull_request: { branches: ["main"] } });
    expect(doc.permissions).toEqual({ contents: "read" });
  });

  it("uses the same two day limit as branches.ts", () => {
    expect(doc.env.BRANCH_MAX_AGE_HOURS).toBe(MAX_AGE_HOURS);
    expect(JSON.parse(results.get("max_age_hours") ?? "{}")).toEqual({
      snippet: MAX_AGE_HOURS,
      workflow: MAX_AGE_HOURS,
    });
  });

  it("fetches the whole history and compares the branch against its base", () => {
    const [checkout, age] = doc.jobs.age!.steps;
    expect(checkout).toMatchObject({ uses: "actions/checkout@v4", with: { "fetch-depth": 0 } });
    expect(age?.run).toContain('git log --reverse --format=%ct "$BASE_REF..$HEAD_SHA"');
    expect(age?.env).toEqual({
      BASE_REF: "origin/${{ github.base_ref }}",
      HEAD_SHA: "${{ github.event.pull_request.head.sha }}",
    });
  });

  it("is the file actionlint checked with no findings", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/trunk-based-development/branch-age.yml"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(results.get("workflow_sha256"));
    expect(results.get("actionlint")).toBe("1.7.7");
    expect(results.get("actionlint_result")).toBe("no findings");
  });
});
