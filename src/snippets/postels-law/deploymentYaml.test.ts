import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/postels-law/deployment.yaml?raw";

/*
 * research/verify/postels-law/run.sh validates this file with kubeconform 0.8.0 against the
 * Kubernetes v1.34.0 Deployment apps/v1 JSON Schema, strict (-strict, standalone-strict schema)
 * and lenient (standalone schema), and does the same with a copy whose "replicas" is misspelled
 * "replica". The results are copied to evidence/verify. Field validation:
 * https://kubernetes.io/docs/reference/kubectl/generated/kubectl_apply/ (read 2026-12-09).
 */
const doc = parse(config);
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/postels-law/results.tsv"),
  "utf8",
);

describe("postels-law deployment.yaml", () => {
  it("sets replicas explicitly and tells readers to validate strictly", () => {
    expect(doc.kind).toBe("Deployment");
    expect(doc.spec.replicas).toBe(6);
    expect(doc.spec.selector.matchLabels).toEqual(doc.spec.template.metadata.labels);
    expect(config).toContain("kubectl apply --validate=strict");
  });

  it("passed both checks, and only the strict one caught the typo", () => {
    for (const mode of ["strict", "lenient"])
      expect(results).toMatch(
        new RegExp(`^kubeconform_${mode}_deployment\\texit=0 Valid=1 Invalid=0 Errors=0$`, "m"),
      );
    expect(results).toMatch(/^kubeconform_strict_typo\texit=1 .*'replica' not allowed$/m);
    expect(results).toMatch(/^kubeconform_lenient_typo\texit=0 Valid=1 /m);
  });
});
