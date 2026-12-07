import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/resource-requests-limits/deployment.yaml?raw";
import { cpuMax, milliCPU, qosClass } from "@/snippets/resource-requests-limits/resources";

/*
 * research/verify/resource-requests-limits/run.sh validates this file with kubeconform (strict,
 * Kubernetes 1.34 schemas) and `kubectl apply --dry-run=server` on k3s v1.34.2, then starts its
 * Pods (image swapped) in the recorded runs. Fields:
 * https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/ (read 2026-12-07).
 */
const doc = parse(config);
const resources = doc.spec.template.spec.containers[0].resources;
const evidence = (file: string) =>
  readFileSync(resolve(process.cwd(), "evidence/verify/resource-requests-limits", file), "utf8");

describe("resource-requests-limits deployment.yaml", () => {
  it("requests less than it may use, so the Pod is Burstable", () => {
    expect(milliCPU(resources.requests.cpu)).toBeLessThan(milliCPU(resources.limits.cpu));
    expect(qosClass([resources])).toBe("Burstable");
    expect(cpuMax(resources.limits.cpu)).toBe("50000 100000");
  });

  it("is the file kubeconform and the server dry run accepted, and the runs started", () => {
    const text = evidence("kubeconform.txt");
    expect(text).toContain("Valid: 1, Invalid: 0, Errors: 0, Skipped: 0");
    expect(text).toContain("additional properties 'request' not allowed");
    expect(text).toContain("deployment.apps/web created (server dry run)");
    expect(text).toContain("must be less than or equal to cpu limit");
    const sha = evidence("results.tsv")
      .split("\n")
      .map((line) => line.split("\t"))
      .find((cells) => cells[6] === "deployment_yaml_sha256")?.[7];
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/resource-requests-limits/deployment.yaml"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(sha);
  });
});
