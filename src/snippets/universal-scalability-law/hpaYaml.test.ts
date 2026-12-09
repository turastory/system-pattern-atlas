import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/universal-scalability-law/hpa.yaml?raw";
import { peak } from "@/snippets/universal-scalability-law/usl";

/*
 * research/verify/universal-scalability-law/run.sh validates this file with kubeconform 0.8.0
 * (strict) against the Kubernetes v1.34.0 HorizontalPodAutoscaler autoscaling/v2 JSON Schema and
 * checks that broken copies fail; the results are copied to evidence/verify.
 */
const doc = parse(config);
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/universal-scalability-law/results.tsv"),
  "utf8",
);

describe("universal-scalability-law hpa.yaml", () => {
  it("keeps maxReplicas below the peak of the fit it records", () => {
    const fit = /alpha=([\d.]+) beta=([\d.]+)/.exec(
      doc.metadata.annotations["capacity.example.com/usl-fit"],
    );
    const model = { alpha: Number(fit?.[1]), beta: Number(fit?.[2]) };
    expect(Math.floor(peak(model))).toBe(22);
    expect(doc.spec.maxReplicas).toBeLessThan(peak(model));
    expect(doc.spec.minReplicas).toBeLessThan(doc.spec.maxReplicas);
  });

  it("passed kubeconform and its broken copies failed", () => {
    expect(results).toMatch(/^kubeconform_hpa\texit=0 Valid=1 Invalid=0 Errors=0$/m);
    for (const broken of ["typo", "max_string", "no_max"])
      expect(results).toMatch(new RegExp(`^kubeconform_${broken}\\texit=1 `, "m"));
  });
});
