import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/graceful-shutdown/deployment.yaml?raw";
import { shutdownBudget } from "@/snippets/graceful-shutdown/shutdown";

/*
 * research/verify/graceful-shutdown/run.sh validates this file with kubeconform (strict,
 * Kubernetes 1.34 schemas) and `kubectl apply --dry-run=server` on k3s v1.34.2, then applies it
 * (image swapped) in the recorded runs. Fields:
 * https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/ and
 * https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/ (read 2026-12-07).
 */
const doc = parse(config);
const spec = doc.spec.template.spec;
const container = spec.containers[0];
const evidence = (file: string) =>
  readFileSync(resolve(process.cwd(), "evidence/verify/graceful-shutdown", file), "utf8");

describe("graceful-shutdown deployment.yaml", () => {
  it("waits in preStop, then drains, all within the grace period", () => {
    const preStopSeconds = container.lifecycle.preStop.sleep.seconds;
    const timeout = container.args[container.args.indexOf("-timeout") + 1];
    expect(preStopSeconds).toBe(5);
    expect(timeout).toBe("20s");
    expect(container.args).toContain("drain");
    expect(
      shutdownBudget({
        preStopSeconds,
        timeoutSeconds: Number.parseInt(timeout, 10),
        terminationGracePeriodSeconds: spec.terminationGracePeriodSeconds,
      }),
    ).toEqual({ neededSeconds: 25, spareSeconds: 5, fits: true });
  });

  it("gates traffic on /readyz", () => {
    expect(container.readinessProbe.httpGet.path).toBe("/readyz");
  });

  it("is the file kubeconform and the server dry run accepted, and the runs applied", () => {
    const text = evidence("kubeconform.txt");
    expect(text).toContain("Valid: 1, Invalid: 0, Errors: 0, Skipped: 0");
    expect(text).toContain("additional properties 'terminationGraceSeconds' not allowed");
    expect(text).toContain("deployment.apps/web created (server dry run)");
    const sha = evidence("results.tsv")
      .split("\n")
      .map((line) => line.split("\t"))
      .find((cells) => cells[6] === "deployment_yaml_sha256")?.[7];
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/graceful-shutdown/deployment.yaml"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(sha);
  });
});
