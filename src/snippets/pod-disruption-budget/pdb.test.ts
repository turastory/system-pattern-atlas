import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import { disruptionsAllowed, evict } from "@/snippets/pod-disruption-budget/budget";
import config from "@/snippets/pod-disruption-budget/pdb.yaml?raw";

/*
 * research/verify/pod-disruption-budget/run.sh validates this file with kubeconform (strict,
 * Kubernetes 1.34 schemas) and `kubectl apply --dry-run=server` on k3s v1.34.2, then applies it in
 * the recorded runs. Fields: https://kubernetes.io/docs/tasks/run-application/configure-pdb/
 * (read 2026-12-07).
 */
const doc = parse(config);
const evidence = (file: string) =>
  readFileSync(resolve(process.cwd(), "evidence/verify/pod-disruption-budget", file), "utf8");

describe("pod-disruption-budget pdb.yaml", () => {
  it("lets one of three Pods go at a time", () => {
    expect(doc.kind).toBe("PodDisruptionBudget");
    expect(doc.spec.minAvailable).toBeUndefined();
    expect(disruptionsAllowed({ maxUnavailable: doc.spec.maxUnavailable }, 3, 3)).toBe(1);
    expect(disruptionsAllowed({ maxUnavailable: doc.spec.maxUnavailable }, 3, 2)).toBe(0);
  });

  it("lets a drain evict Pods that are running but not Ready", () => {
    expect(doc.spec.unhealthyPodEvictionPolicy).toBe("AlwaysAllow");
    const none = { currentHealthy: 0, desiredHealthy: 2, disruptionsAllowed: 0 };
    expect(
      evict({ phase: "Running", ready: false }, none, doc.spec.unhealthyPodEvictionPolicy),
    ).toBe(201);
  });

  it("is the file kubeconform and the server dry run accepted, and the runs applied", () => {
    const text = evidence("kubeconform.txt");
    expect(text).toContain("Valid: 1, Invalid: 0, Errors: 0, Skipped: 0");
    expect(text).toContain("additional properties 'maxUnavailble' not allowed");
    expect(text).toContain("poddisruptionbudget.policy/web created (server dry run)");
    expect(text).toContain('Unsupported value: "Always"');
    const sha = evidence("results.tsv")
      .split("\n")
      .map((line) => line.split("\t"))
      .find((cells) => cells[6] === "pdb_yaml_sha256")?.[7];
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/pod-disruption-budget/pdb.yaml"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(sha);
  });
});
