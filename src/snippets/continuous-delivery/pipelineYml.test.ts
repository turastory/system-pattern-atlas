import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import workflow from "@/snippets/continuous-delivery/pipeline.yml?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/continuous-delivery/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (metric: string) =>
  rows.find((cells) => cells[0] === "cd/actionlint" && cells[6] === metric)?.[7] ?? "";

interface Step {
  readonly uses?: string;
  readonly run?: string;
  readonly with?: Record<string, string>;
}
interface Job {
  readonly needs?: string | readonly string[];
  readonly environment?: string;
  readonly steps: readonly Step[];
}
const { jobs } = parse(workflow) as { jobs: Record<string, Job> };
const runs = (job: Job) => job.steps.map((step) => step.run ?? "").join("\n");

describe("continuous-delivery pipeline.yml", () => {
  it("is the file actionlint checked with no findings", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/continuous-delivery/pipeline.yml"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("snippet_sha256"));
    expect(cell("result")).toBe("no findings");
  });

  it("builds once and uploads the artifact", () => {
    const building = Object.entries(jobs).filter(([, job]) => runs(job).includes("go build"));
    expect(building.map(([name]) => name)).toEqual(["build"]);
    expect(runs(jobs.build!)).toContain("-trimpath");
    expect(jobs.build!.steps.some((step) => step.uses?.startsWith("actions/upload-artifact"))).toBe(
      true,
    );
  });

  it("promotes that artifact by digest to stage, then production", () => {
    for (const name of ["integration", "stage", "production"]) {
      const job = jobs[name]!;
      const download = job.steps.find((step) => step.uses?.startsWith("actions/download-artifact"));
      expect(download?.with?.name, name).toBe("app-${{ github.sha }}");
    }
    for (const name of ["stage", "production"]) {
      expect(jobs[name]!.environment).toBe(name);
      expect(runs(jobs[name]!)).toContain('promote app "${{ needs.build.outputs.digest }}"');
      expect(runs(jobs[name]!)).toContain("smoke");
    }
    expect(jobs.production!.needs).toContain("stage");
    expect(jobs.stage!.needs).toContain("integration");
  });
});
