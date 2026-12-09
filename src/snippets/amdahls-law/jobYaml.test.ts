import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/amdahls-law/job.yaml?raw";
import { processorsFor, speedup } from "@/snippets/amdahls-law/amdahl";

/*
 * research/verify/amdahls-law/run.sh validates this file with kubeconform 0.8.0 (strict) against
 * the Kubernetes v1.34.0 Job batch/v1 JSON Schema and checks that a copy with a misspelled field
 * fails; the results are copied to evidence/verify. GOMAXPROCS default:
 * https://go.dev/doc/go1.25 (read 2026-12-08).
 */
const doc = parse(config);
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/amdahls-law/results.tsv"),
  "utf8",
);
const container = doc.spec.template.spec.containers[0];

describe("amdahls-law job.yaml", () => {
  it("sets a CPU limit, which Go 1.25+ takes as the default GOMAXPROCS on Linux", () => {
    expect(container.resources.limits.cpu).toBe("4");
    expect(container.resources.requests.cpu).toBe(container.resources.limits.cpu);
    expect(container.env ?? []).not.toContainEqual(expect.objectContaining({ name: "GOMAXPROCS" }));
  });

  it("matches the numbers in its comment", () => {
    const cpus = Number(container.resources.limits.cpu);
    expect(speedup(0.2, cpus)).toBeCloseTo(2.5, 12);
    expect(processorsFor(0.2, 2.5)).toBe(cpus);
    expect(config).toContain("the limit is 5x");
  });

  it("is a Job that does not restart its Pod in place", () => {
    expect(doc.apiVersion).toBe("batch/v1");
    expect(doc.kind).toBe("Job");
    expect(doc.spec.template.spec.restartPolicy).toBe("Never");
  });

  it("passed kubeconform and its broken copy failed", () => {
    expect(results).toMatch(/^kubeconform_job\tk8s=1\.34\.0 exit=0 Valid=1 Invalid=0 Errors=0$/m);
    expect(results).toMatch(/^kubeconform_typo\texit=1 /m);
  });
});
