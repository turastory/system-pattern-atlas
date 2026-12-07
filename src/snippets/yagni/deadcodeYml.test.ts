import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import workflow from "@/snippets/yagni/deadcode.yml?raw";

/*
 * research/verify/yagni/run.sh checks this file with actionlint 1.7.7 and runs its deadcode
 * command on every state of the lab. deadcode (https://pkg.go.dev/golang.org/x/tools/cmd/deadcode)
 * reports functions that no main function reaches through calls; it exits 0 either way, so the
 * step fails on non-empty output.
 */
interface Step {
  readonly uses?: string;
  readonly run?: string;
  readonly with?: Record<string, string>;
}
const doc = parse(workflow) as {
  on: Record<string, unknown>;
  permissions: Record<string, string>;
  jobs: Record<string, { steps: readonly Step[] }>;
};
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/yagni/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);

describe("yagni deadcode.yml", () => {
  it("runs on pull requests with read-only permissions", () => {
    expect(Object.keys(doc.on)).toEqual(["pull_request", "push"]);
    expect(doc.permissions).toEqual({ contents: "read" });
  });

  it("fails the job when deadcode prints anything", () => {
    const steps = doc.jobs.deadcode?.steps ?? [];
    expect(steps.map((step) => step.uses ?? "run")).toEqual([
      "actions/checkout@v4",
      "actions/setup-go@v5",
      "run",
    ]);
    const script = steps[2]?.run ?? "";
    expect(script).toContain(results.get("deadcode_cmd"));
    expect(script).toMatch(/if \[ -n "\$out" \]; then[\s\S]*exit 1/);
  });

  it("is the file actionlint checked with no findings", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/yagni/deadcode.yml"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(results.get("workflow_sha256"));
    expect(results.get("actionlint")).toBe("1.7.7");
    expect(results.get("actionlint_result")).toBe("no findings");
  });

  it("found unreachable functions only in the plugin states of the recorded run", () => {
    for (const state of ["simple", "simple-stream", "simple-json"])
      expect(results.get(`deadcode_${state}`), state).toBe("count=0 list=");
    for (const state of ["plugin", "plugin-stream", "plugin-json"])
      expect(results.get(`deadcode_${state}`), state).toBe("count=2 list=Formats,FieldsByName");
  });
});
