import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/rolling-update/deployment.yaml?raw";
import { rolloutBounds } from "@/snippets/rolling-update/rolling";

/*
 * research/verify/rolling-update/run.sh validates this file with kubeconform (strict, Kubernetes
 * 1.34 schemas) and `kubectl apply --dry-run=server` on k3s v1.34.2, then applies it (image
 * swapped) in the recorded runs. Fields:
 * https://kubernetes.io/docs/concepts/workloads/controllers/deployment/ and
 * https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/ (read 2026-12-06).
 */
const doc = parse(config);
const container = doc.spec.template.spec.containers[0];
const evidence = (file: string) =>
  readFileSync(resolve(process.cwd(), "evidence/verify/rolling-update", file), "utf8");

describe("rolling-update deployment.yaml", () => {
  it("never drops below the replica count and adds one Pod at a time", () => {
    expect(doc.spec.strategy.type).toBe("RollingUpdate");
    expect(rolloutBounds(doc.spec.replicas, doc.spec.strategy.rollingUpdate)).toEqual({
      surge: 1,
      unavailable: 0,
      maxPods: 5,
      minAvailable: 4,
    });
  });

  it("gates traffic on /readyz and keeps serving through a preStop sleep", () => {
    expect(container.readinessProbe.httpGet.path).toBe("/readyz");
    expect(container.lifecycle.preStop.sleep.seconds).toBe(5);
    expect(doc.spec.template.spec.terminationGracePeriodSeconds).toBeGreaterThan(
      container.lifecycle.preStop.sleep.seconds,
    );
  });

  it("is the file kubeconform and the server dry run accepted, and the runs applied", () => {
    const text = evidence("kubeconform.txt");
    expect(text).toContain("Valid: 1, Invalid: 0, Errors: 0, Skipped: 0");
    expect(text).toContain("additional properties 'maxUnavailble' not allowed");
    expect(text).toContain("deployment.apps/web created (server dry run)");
    const sha = evidence("results.tsv")
      .split("\n")
      .map((line) => line.split("\t"))
      .find((cells) => cells[6] === "deployment_yaml_sha256")?.[7];
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/rolling-update/deployment.yaml"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(sha);
  });
});
