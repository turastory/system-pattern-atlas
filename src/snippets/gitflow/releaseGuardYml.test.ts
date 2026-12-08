import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import workflow from "@/snippets/gitflow/release-guard.yml?raw";

/*
 * research/verify/gitflow/run.sh checks this file with actionlint 1.7.7 and runs its run: step
 * on release-1.1.0 of each recorded history before the release is finished.
 */
interface Step {
  readonly uses?: string;
  readonly with?: Record<string, unknown>;
  readonly run?: string;
}
const doc = parse(workflow) as {
  on: Record<string, unknown>;
  permissions: Record<string, string>;
  jobs: Record<string, { "timeout-minutes": number; steps: readonly Step[] }>;
};
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/gitflow/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const result = (name: string) =>
  JSON.parse(results.get(`${name}_result`) ?? "{}") as {
    releaseBranch: { guard: { pass: boolean; output: string } };
  };

describe("gitflow release-guard.yml", () => {
  it("runs on pushes to develop and release branches, read-only", () => {
    expect(doc.on).toEqual({ push: { branches: ["develop", "release-*"] } });
    expect(doc.permissions).toEqual({ contents: "read" });
  });

  it("fetches every tag and lists released commits missing from HEAD", () => {
    const [checkout, check] = doc.jobs["merged-back"]!.steps;
    expect(checkout).toMatchObject({ uses: "actions/checkout@v4", with: { "fetch-depth": 0 } });
    expect(check?.run).toContain('git rev-list --no-merges "$tag" ^HEAD');
  });

  it("passed when the hotfix was merged back and failed when it was not", () => {
    expect(result("gitflow").releaseBranch.guard.pass).toBe(true);
    const forgot = result("gitflow-forgot").releaseBranch.guard;
    expect(forgot.pass).toBe(false);
    expect(forgot.output).toBe("::error::1.0.1 has 2 commit(s) missing here: <sha> <sha>");
  });

  it("is the file actionlint checked with no findings", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/gitflow/release-guard.yml"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(results.get("workflow_sha256"));
    expect(results.get("actionlint")).toBe("1.7.7");
    expect(results.get("actionlint_result")).toBe("no findings");
  });
});
