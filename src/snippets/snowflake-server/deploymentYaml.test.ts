import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/snowflake-server/deployment.yaml?raw";
import { drift } from "@/snippets/snowflake-server/fleet";

/*
 * research/verify/snowflake-server/run.sh validates this file with kubeconform 0.8.0 in strict
 * mode against the Kubernetes v1.34.0 Deployment apps/v1 JSON Schema, and does the same with a
 * hand-edited live copy made by the same edits as `live` below. Both pass: schema validation
 * cannot tell drift. kubectl apply sets only the fields the file names:
 * https://kubernetes.io/docs/tasks/manage-kubernetes-objects/declarative-config/ (read 2026-12-09).
 */
const live = config
  .replace(/^ {2}replicas: 6$/m, "  replicas: 7\n  minReadySeconds: 30")
  .replace(/checkout:2\.8\.1$/m, "checkout:2.8.1-hotfix");
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/snowflake-server/results.tsv"),
  "utf8",
);

describe("snowflake-server deployment.yaml", () => {
  it("declares the servers and tells readers how to compare live with the file", () => {
    const doc = parse(config);
    expect(doc.kind).toBe("Deployment");
    expect(doc.spec.strategy.type).toBe("RollingUpdate");
    expect(doc.spec.selector.matchLabels).toEqual(doc.spec.template.metadata.labels);
    expect(config).toContain("kubectl diff -f deployment.yaml");
  });

  it("finds the hand edits that kubeconform accepts", () => {
    const d = drift(parse(config), parse(live));
    expect(d.changed).toEqual([
      { path: "spec.replicas", declared: 6, live: 7 },
      {
        path: "spec.template.spec.containers.0.image",
        declared: "registry.example.com/checkout:2.8.1",
        live: "registry.example.com/checkout:2.8.1-hotfix",
      },
    ]);
    expect(d.missing).toEqual([]);
    expect(d.outside).toEqual(["spec.minReadySeconds"]);
    for (const name of ["declared", "live"])
      expect(results).toMatch(
        new RegExp(`^kubeconform_strict_${name}\\texit=0 Valid=1 Invalid=0 Errors=0$`, "m"),
      );
    expect(results).toMatch(/^live_copy_diff_lines\t5$/m);
  });
});
