import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/multi-az/deployment.yaml?raw";
import { placeReplicas } from "@/snippets/multi-az/zoneSpread";

/*
 * research/verify/multi-az/run.sh validates this file with kubeconform (strict, Kubernetes 1.34
 * schemas) and `kubectl apply --dry-run=server` on k3s v1.34.2. This test keeps the file in line
 * with what the page says. Field meanings:
 * https://kubernetes.io/docs/concepts/scheduling-eviction/topology-spread-constraints/ (read
 * 2026-12-06).
 */
const doc = parse(config);
const [zone, host] = doc.spec.template.spec.topologySpreadConstraints;

describe("multi-az deployment.yaml", () => {
  it("spreads by the zone label with maxSkew 1 and DoNotSchedule", () => {
    expect(zone.topologyKey).toBe("topology.kubernetes.io/zone");
    expect(zone.maxSkew).toBe(1);
    expect(zone.whenUnsatisfiable).toBe("DoNotSchedule");
    expect(zone.labelSelector.matchLabels).toEqual(doc.spec.template.metadata.labels);
  });

  it("prefers different nodes inside a zone without blocking scheduling", () => {
    expect(host.topologyKey).toBe("kubernetes.io/hostname");
    expect(host.whenUnsatisfiable).toBe("ScheduleAnyway");
  });

  it("puts its 6 replicas 2, 2, 2 over three zones", () => {
    const zones = ["a", "b", "c"].map((name) => ({ name, pods: 0, schedulable: true }));
    const placed = placeReplicas(zones, doc.spec.replicas, zone.maxSkew, zone.whenUnsatisfiable);
    expect(placed.zones.map((z) => z.pods)).toEqual([2, 2, 2]);
  });

  it("passed kubeconform and a server dry run, and failed kubeconform with a misspelt field", () => {
    const text = readFileSync(
      resolve(process.cwd(), "evidence/verify/multi-az/kubeconform.txt"),
      "utf8",
    );
    expect(text).toContain("Valid: 1, Invalid: 0, Errors: 0, Skipped: 0");
    expect(text).toContain("additional properties 'whenUnsatisfiabel' not allowed");
    expect(text).toContain("deployment.apps/web created (server dry run)");
  });
});
