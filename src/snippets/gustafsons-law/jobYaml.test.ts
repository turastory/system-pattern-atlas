import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/gustafsons-law/job.yaml?raw";

/*
 * research/verify/gustafsons-law/run.sh validates this file with kubeconform 0.8.0 (strict)
 * against the Kubernetes v1.34.0 Job batch/v1 JSON Schema and checks that broken copies fail; the
 * results are copied to evidence/verify. Fields:
 * https://kubernetes.io/docs/concepts/workloads/controllers/job/ (read 2026-12-08).
 */
const doc = parse(config);
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/gustafsons-law/results.tsv"),
  "utf8",
);

describe("gustafsons-law job.yaml", () => {
  it("runs one fixed-size shard per Pod, all at once", () => {
    expect(doc.spec.completionMode).toBe("Indexed");
    expect(doc.spec.parallelism).toBe(doc.spec.completions);
    const worker = doc.spec.template.spec.containers[0];
    expect(worker.args).toContain(`--shards=${doc.spec.completions}`);
    expect(worker.env).toContainEqual({ name: "ROWS_PER_SHARD", value: "2000000" });
  });

  it("uses a per-index retry limit, which needs restartPolicy Never", () => {
    expect(doc.spec.backoffLimitPerIndex).toBe(1);
    expect(doc.spec.template.spec.restartPolicy).toBe("Never");
  });

  it("passed kubeconform and its broken copies failed", () => {
    expect(results).toMatch(/^kubeconform_job\texit=0 Valid=1 Invalid=0 Errors=0$/m);
    for (const broken of ["typo", "completions_string"])
      expect(results).toMatch(new RegExp(`^kubeconform_${broken}\\texit=1 `, "m"));
  });
});
