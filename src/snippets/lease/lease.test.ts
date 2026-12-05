import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/lease/lease.yaml?raw";

/*
 * kubeconform validates this file against the Kubernetes 1.34 schemas in strict mode, and a
 * misspelt field must fail (research/verify/lease/run.sh). The fields match the node Lease the
 * recorded k3s v1.34.2 run read with kubectl (evidence/verify/lease/node-lease.json).
 * Fields: https://kubernetes.io/docs/reference/kubernetes-api/cluster-resources/lease-v1/
 */

const lease = parse(config);
const recorded = JSON.parse(
  readFileSync(resolve(process.cwd(), "evidence/verify/lease/node-lease.json"), "utf8"),
).items[0];

describe("lease lease.yaml", () => {
  it("is a node Lease shaped like the one the kubelet kept", () => {
    expect(lease.apiVersion).toBe(recorded.apiVersion);
    expect(lease.kind).toBe("Lease");
    expect(lease.metadata.namespace).toBe(recorded.metadata.namespace);
    expect(Object.keys(lease.spec).sort()).toEqual(Object.keys(recorded.spec).sort());
    expect(lease.spec.leaseDurationSeconds).toBe(recorded.spec.leaseDurationSeconds);
    expect(lease.spec.holderIdentity).toBe(lease.metadata.name);
  });

  it("passed kubeconform and failed it with a misspelt field", () => {
    const log = readFileSync(
      resolve(process.cwd(), "evidence/verify/lease/kubeconform.txt"),
      "utf8",
    );
    expect(log).toContain("Valid: 1, Invalid: 0, Errors: 0, Skipped: 0");
    expect(log).toContain("additional properties 'leaseDurationSecs' not allowed");
  });
});
