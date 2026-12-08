import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import workflow from "@/snippets/test-pyramid/pyramid.yml?raw";

/*
 * research/verify/test-pyramid/run.py checks this file with actionlint 1.7.7 and runs its two
 * go test commands on the Go example (site/src/snippets/test-pyramid). `go test -short` sets
 * testing.Short(), which the end-to-end test checks to skip itself; `-run E2E` selects tests whose
 * name matches E2E (https://pkg.go.dev/cmd/go#hdr-Testing_flags).
 */
interface Step {
  readonly uses?: string;
  readonly name?: string;
  readonly run?: string;
}
interface Job {
  readonly needs?: string;
  readonly steps: readonly Step[];
}
const doc = parse(workflow) as {
  on: Record<string, unknown>;
  permissions: Record<string, string>;
  jobs: Record<string, Job>;
};
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/test-pyramid/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);

describe("test-pyramid pyramid.yml", () => {
  it("runs on pull requests with read-only permissions", () => {
    expect(Object.keys(doc.on)).toEqual(["pull_request", "push"]);
    expect(doc.permissions).toEqual({ contents: "read" });
  });

  it("runs the fast unit stage first and the end-to-end stage after it", () => {
    expect(Object.keys(doc.jobs)).toEqual(["unit", "e2e"]);
    expect(doc.jobs.unit?.needs).toBeUndefined();
    expect(doc.jobs.e2e?.needs).toBe("unit");
    expect(doc.jobs.unit?.steps.at(-1)?.run).toBe("go test -short ./...");
    expect(doc.jobs.e2e?.steps.at(-1)?.run).toBe("go test -run E2E ./...");
  });

  it("is the file actionlint checked with no findings", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/test-pyramid/pyramid.yml"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(results.get("workflow_sha256"));
    expect(results.get("actionlint")).toBe("1.7.7");
    expect(results.get("actionlint_result")).toBe("no findings");
  });

  it("ran the unit tests and skipped the end-to-end test in the unit stage", () => {
    const unit = results.get("workflow_unit") ?? "";
    expect(unit).toContain("skipped=TestE2EPlaceOrder");
    expect(unit).toMatch(/passed=TestUnitPrice,/);
    expect(results.get("workflow_e2e")).toContain("passed=TestE2EPlaceOrder skipped=-");
  });
});
