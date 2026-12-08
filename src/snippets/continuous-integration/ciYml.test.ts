import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import workflow from "@/snippets/continuous-integration/ci.yml?raw";

/*
 * research/verify/continuous-integration/run.sh checks this file with actionlint 1.7.7 and runs
 * its run: steps, in order, on every merge of the recorded git histories. GitHub Docs: a merge
 * queue needs the workflow to run on merge_group
 * (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue).
 */
interface Step {
  readonly name?: string;
  readonly uses?: string;
  readonly run?: string;
}
const doc = parse(workflow) as {
  on: Record<string, unknown>;
  permissions: Record<string, string>;
  jobs: Record<string, { "timeout-minutes": number; steps: readonly Step[] }>;
};
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/continuous-integration/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);

describe("continuous-integration ci.yml", () => {
  it("builds every push to main, every pull request and every merge queue group", () => {
    expect(Object.keys(doc.on)).toEqual(["push", "pull_request", "merge_group"]);
    expect(doc.on.push).toEqual({ branches: ["main"] });
    expect(doc.permissions).toEqual({ contents: "read" });
  });

  it("vets, builds and tests, with a ten minute timeout", () => {
    const build = doc.jobs.build!;
    expect(build["timeout-minutes"]).toBe(10);
    const runs = build.steps.filter((step) => step.run);
    expect(runs.map((step) => step.run)).toEqual([
      "go vet ./...",
      "go build ./...",
      "go test ./...",
    ]);
    expect(JSON.parse(results.get("steps") ?? "[]")).toEqual(
      runs.map((step) => ({ Name: step.name, Run: step.run })),
    );
  });

  it("is the file actionlint checked with no findings", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/continuous-integration/ci.yml"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(results.get("workflow_sha256"));
    expect(results.get("actionlint")).toBe("1.7.7");
    expect(results.get("actionlint_result")).toBe("no findings");
  });
});
