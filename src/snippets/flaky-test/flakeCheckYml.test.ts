import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import workflow from "@/snippets/flaky-test/flake-check.yml?raw";

/*
 * research/verify/flaky-test/run.sh checks this workflow with actionlint 1.7.7 and records its
 * sha256. The flags are documented in `go help testflag` (-race, -count, -shuffle) and at
 * https://vitest.dev/config/sequence and https://vitest.dev/config/retry.
 */
interface Step {
  readonly uses?: string;
  readonly run?: string;
}
const doc = parse(workflow) as {
  on: Record<string, unknown>;
  permissions: Record<string, string>;
  jobs: Record<string, { steps: readonly Step[] }>;
};
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/flaky-test/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const runs = (job: string) => (doc.jobs[job]?.steps ?? []).map((step) => step.run ?? "").join("\n");

describe("flaky-test flake-check.yml", () => {
  it("runs on pull requests with read-only permissions", () => {
    expect(Object.keys(doc.on)).toEqual(["pull_request"]);
    expect(doc.permissions).toEqual({ contents: "read" });
  });

  it("repeats Go tests in shuffled order with the race detector", () => {
    expect(runs("go")).toContain("go test -race -count=20 -shuffle=on ./...");
  });

  it("repeats the vitest suite with a new seed each time and no retries", () => {
    const script = runs("vitest");
    expect(script).toContain("--sequence.shuffle");
    expect(script).toContain('--sequence.seed="$seed"');
    expect(script).toContain("--retry=0");
    expect(script).toMatch(/exit 1/);
  });

  it("is the file actionlint checked with no findings", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/flaky-test/flake-check.yml"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(results.get("workflow_sha256"));
    expect(results.get("actionlint")).toBe("1.7.7");
    expect(results.get("actionlint_result")).toBe("no findings");
  });
});
