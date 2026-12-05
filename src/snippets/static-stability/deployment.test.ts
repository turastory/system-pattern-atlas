import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import { provisionFor } from "@/snippets/static-stability/capacity";
import config from "@/snippets/static-stability/deployment.yaml?raw";

/*
 * research/verify/static-stability/run.sh validates this file with kubeconform (strict,
 * Kubernetes 1.34 schemas) and `kubectl apply --dry-run=server` on k3s v1.34.2. This test keeps
 * the replica count equal to what capacity.ts plans for a load that needs 6 replicas over 3
 * zones. minDomains: https://kubernetes.io/docs/concepts/scheduling-eviction/topology-spread-constraints/
 */
const doc = parse(config);
const [zone] = doc.spec.template.spec.topologySpreadConstraints;

describe("static-stability deployment.yaml", () => {
  it("runs the replicas capacity.ts plans for 6 needed over 3 zones", () => {
    expect(doc.spec.replicas).toBe(provisionFor(6, 3).total);
  });

  it("spreads over 3 zones and stays Pending rather than packing fewer zones", () => {
    expect(zone.topologyKey).toBe("topology.kubernetes.io/zone");
    expect(zone.minDomains).toBe(3);
    expect(zone.whenUnsatisfiable).toBe("DoNotSchedule");
  });

  it("passed kubeconform and a server dry run, and failed kubeconform with a misspelt field", () => {
    const text = readFileSync(
      resolve(process.cwd(), "evidence/verify/static-stability/kubeconform.txt"),
      "utf8",
    );
    expect(text).toContain("Valid: 1, Invalid: 0, Errors: 0, Skipped: 0");
    expect(text).toContain("additional properties 'minDomain' not allowed");
    expect(text).toContain("deployment.apps/web created (server dry run)");
  });
});
