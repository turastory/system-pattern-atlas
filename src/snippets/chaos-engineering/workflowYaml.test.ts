import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import workflow from "@/snippets/chaos-engineering/workflow.yaml?raw";

/*
 * research/verify/chaos-engineering/run.sh validates this file with kubeconform v0.8.0 (-strict)
 * against a JSON Schema made from the Chaos Mesh v2.8.9 CRD (workflows.chaos-mesh.org,
 * v1alpha1), and checks that four broken copies are rejected. Field names from the Chaos Mesh
 * docs: https://chaos-mesh.org/docs/create-chaos-mesh-workflow/,
 * https://chaos-mesh.org/docs/status-check-in-workflow/ and
 * https://chaos-mesh.org/docs/simulate-network-chaos-on-kubernetes/.
 */
type Template = { name: string; templateType: string } & Record<string, unknown>;
const doc = parse(workflow) as {
  apiVersion: string;
  kind: string;
  spec: { entry: string; templates: Template[] };
};
const template = (name: string) => doc.spec.templates.find((t) => t.name === name);
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/chaos-engineering/results.tsv"),
  "utf8",
);
const config = Object.fromEntries(
  (results.match(/^config\t(.*)$/m)?.[1] ?? "").split(" ").map((pair) => pair.split("=")),
);

describe("chaos-engineering workflow.yaml", () => {
  it("runs the fault and the steady-state check in parallel", () => {
    expect(doc.apiVersion).toBe("chaos-mesh.org/v1alpha1");
    expect(doc.kind).toBe("Workflow");
    expect(template(doc.spec.entry)).toMatchObject({
      templateType: "Parallel",
      children: ["recommendations-latency", "steady-state"],
    });
  });

  it("injects the lab's latency into the lab's share of checkout", () => {
    expect(template("recommendations-latency")).toMatchObject({
      templateType: "NetworkChaos",
      networkChaos: {
        action: "delay",
        mode: "fixed-percent",
        value: config.percent,
        direction: "to",
        delay: { latency: `${Number(config.delay_ms) / 1000}s` },
      },
    });
  });

  it("aborts after the lab's failureThreshold failed checks", () => {
    expect(template("steady-state")).toMatchObject({
      templateType: "StatusCheck",
      abortWithStatusCheck: true,
      statusCheck: {
        mode: "Continuous",
        type: "HTTP",
        intervalSeconds: Number(config.check_every_s),
        failureThreshold: Number(config.failure_threshold),
      },
    });
  });

  it("passed kubeconform and its broken copies did not", () => {
    expect(results).toContain("kubeconform\tv0.8.0");
    expect(results).toContain("kubeconform_workflow\texit=0 Valid=1 Invalid=0 Errors=0");
    for (const name of ["typo", "mode", "statuscheck_mode", "threshold_string"])
      expect(results).toMatch(new RegExp(`^kubeconform_${name}\\texit=1 `, "m"));
  });
});
