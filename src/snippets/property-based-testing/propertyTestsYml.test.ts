import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import workflow from "@/snippets/property-based-testing/property-tests.yml?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const results = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/property-based-testing/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => [line.slice(0, line.indexOf("\t")), line.slice(line.indexOf("\t") + 1)]),
);

interface Step {
  readonly run?: string;
  readonly env?: Record<string, string>;
}
interface Job {
  readonly if: string;
  readonly steps: readonly Step[];
}
const parsed = parse(workflow) as {
  readonly on: Record<string, unknown>;
  readonly jobs: Record<string, Job>;
};
const runs = (job: Job) => job.steps.map((step) => step.run ?? "").join("\n");

describe("property-based-testing property-tests.yml", () => {
  it("is the file actionlint checked with no findings", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/property-based-testing/property-tests.yml"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(results.workflow_sha256);
    expect(results.actionlint).toBe("v1.7.12");
    expect(results.actionlint_result).toBe("findings=0");
  });

  it("runs pull requests on the pinned seed and testing/quick's default count", () => {
    const job = parsed.jobs["pull-request"]!;
    expect(job.if).toContain("pull_request");
    expect(runs(job)).toContain("go test");
    expect(runs(job)).not.toContain("-quickchecks");
    expect(job.steps.some((step) => step.env?.QUICK_SEED)).toBe(false);
  });

  it("runs 10,000 cases nightly on a new, logged seed that a manual run can replay", () => {
    expect(Object.keys(parsed.on)).toEqual(["pull_request", "schedule", "workflow_dispatch"]);
    const job = parsed.jobs.nightly!;
    const step = job.steps.find((s) => s.env?.QUICK_SEED);
    expect(step?.env?.QUICK_SEED).toBe("${{ inputs.seed || github.run_id }}");
    expect(step?.run).toContain('echo "QUICK_SEED=$QUICK_SEED"');
    expect(step?.run).toContain("-quickchecks=10000");
    expect(results.snippet_go_nightly).toBe("seed=20261208 quickchecks=10000 PASS");
  });
});
