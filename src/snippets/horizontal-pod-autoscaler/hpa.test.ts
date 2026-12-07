import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/horizontal-pod-autoscaler/hpa.yaml?raw";
import { scaleUp } from "@/snippets/horizontal-pod-autoscaler/replicas";

/*
 * research/verify/horizontal-pod-autoscaler/run.sh validates this file with kubeconform (strict,
 * Kubernetes 1.34 schemas) and `kubectl apply --dry-run=server` on k3s v1.34.2, then applies it in
 * the recorded runs. Fields:
 * https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/
 * (read 2026-12-07).
 */
const doc = parse(config);
const evidence = (file: string) =>
  readFileSync(resolve(process.cwd(), "evidence/verify/horizontal-pod-autoscaler", file), "utf8");

describe("horizontal-pod-autoscaler hpa.yaml", () => {
  it("targets half of the CPU request between 1 and 8 replicas", () => {
    const target = doc.spec.metrics[0].resource.target;
    expect(doc.spec.scaleTargetRef).toMatchObject({ kind: "Deployment", name: "web" });
    expect(target).toEqual({ type: "Utilization", averageUtilization: 50 });
    const bounds = { minReplicas: doc.spec.minReplicas, maxReplicas: doc.spec.maxReplicas };
    expect(
      scaleUp({ currentReplicas: 1, readyPods: 1, utilization: 250, target: 50 }, bounds),
    ).toBe(5);
  });

  it("writes out the default scale-up and shortens the scale-down window", () => {
    expect(doc.spec.behavior.scaleUp.stabilizationWindowSeconds).toBe(0);
    expect(doc.spec.behavior.scaleUp.selectPolicy).toBe("Max");
    expect(doc.spec.behavior.scaleUp.policies).toEqual([
      { type: "Percent", value: 100, periodSeconds: 15 },
      { type: "Pods", value: 4, periodSeconds: 15 },
    ]);
    expect(doc.spec.behavior.scaleDown.stabilizationWindowSeconds).toBe(60);
  });

  it("is the file kubeconform and the server dry run accepted, and the runs applied", () => {
    const text = evidence("kubeconform.txt");
    expect(text).toContain("Valid: 1, Invalid: 0, Errors: 0, Skipped: 0");
    expect(text).toContain("additional properties 'averageUtilisation' not allowed");
    expect(text).toContain("horizontalpodautoscaler.autoscaling/web created (server dry run)");
    expect(text).toContain("must be less than or equal to 3600");
    const sha = evidence("results.tsv")
      .split("\n")
      .map((line) => line.split("\t"))
      .find((cells) => cells[6] === "hpa_yaml_sha256")?.[7];
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/horizontal-pod-autoscaler/hpa.yaml"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(sha);
  });
});
