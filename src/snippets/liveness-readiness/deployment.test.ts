import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/liveness-readiness/deployment.yaml?raw";
import { startupBudgetSeconds } from "@/snippets/liveness-readiness/probes";

/*
 * research/verify/liveness-readiness/run.sh validates this file with kubeconform (strict,
 * Kubernetes 1.34 schemas) and `kubectl apply --dry-run=server` on k3s v1.34.2. This test keeps the
 * file in line with what the page says. Field meanings and defaults:
 * https://kubernetes.io/docs/concepts/workloads/pods/probes/ (read 2026-12-06).
 */
const doc = parse(config);
const container = doc.spec.template.spec.containers[0];

describe("liveness-readiness deployment.yaml", () => {
  it("gives the app 60 s to start before liveness takes over", () => {
    const { failureThreshold, periodSeconds } = container.startupProbe;
    expect(startupBudgetSeconds(failureThreshold, periodSeconds)).toBe(60);
    expect(container.startupProbe.httpGet.path).toBe(container.livenessProbe.httpGet.path);
  });

  it("restarts on /livez and takes the pod out of traffic on /readyz", () => {
    expect(container.livenessProbe.httpGet.path).toBe("/livez");
    expect(container.readinessProbe.httpGet.path).toBe("/readyz");
    expect(container.livenessProbe.successThreshold ?? 1).toBe(1);
  });

  it("passed kubeconform and a server dry run, and failed kubeconform with a misspelt field", () => {
    const text = readFileSync(
      resolve(process.cwd(), "evidence/verify/liveness-readiness/kubeconform.txt"),
      "utf8",
    );
    expect(text).toContain("Valid: 1, Invalid: 0, Errors: 0, Skipped: 0");
    expect(text).toContain("additional properties 'failureTreshold' not allowed");
    expect(text).toContain("deployment.apps/api created (server dry run)");
  });
});
