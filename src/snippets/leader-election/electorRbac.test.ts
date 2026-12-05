import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parseAllDocuments } from "yaml";

import config from "@/snippets/leader-election/elector-rbac.yaml?raw";

/*
 * kubeconform validates this file against the Kubernetes 1.34 schemas in strict mode, and the
 * recorded Kubernetes runs ran their electors as this ServiceAccount on k3s v1.34.2
 * (research/verify/leader-election/run.sh). client-go's LeaseLock reads, creates and updates one
 * Lease: https://pkg.go.dev/k8s.io/client-go/tools/leaderelection/resourcelock (read 2026-12-06).
 */

const [account, role, binding] = parseAllDocuments(config).map((doc) => doc.toJS());

describe("leader-election elector-rbac.yaml", () => {
  it("lets the ServiceAccount get, create and update Leases and nothing else", () => {
    expect(account.kind).toBe("ServiceAccount");
    expect(role.kind).toBe("Role");
    expect(role.rules).toEqual([
      {
        apiGroups: ["coordination.k8s.io"],
        resources: ["leases"],
        verbs: ["get", "create", "update"],
      },
    ]);
  });

  it("binds that Role to that ServiceAccount in the same namespace", () => {
    expect(binding.roleRef).toEqual({
      apiGroup: "rbac.authorization.k8s.io",
      kind: "Role",
      name: role.metadata.name,
    });
    expect(binding.subjects).toEqual([
      {
        kind: "ServiceAccount",
        name: account.metadata.name,
        namespace: account.metadata.namespace,
      },
    ]);
    expect(role.metadata.namespace).toBe(account.metadata.namespace);
  });

  it("passed kubeconform in the recorded run", () => {
    const log = readFileSync(
      resolve(process.cwd(), "evidence/verify/leader-election/kubeconform.txt"),
      "utf8",
    );
    expect(log).toContain("Valid: 3, Invalid: 0, Errors: 0, Skipped: 0");
  });
});
