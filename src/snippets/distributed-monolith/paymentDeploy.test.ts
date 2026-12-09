import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import workflow from "@/snippets/distributed-monolith/payment-deploy.yml?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const recorded = readFileSync(
  resolve(process.cwd(), "evidence/verify/distributed-monolith/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"))
  .find(([key]) => key === "dm_actionlint")?.[1];

interface Step {
  readonly run?: string;
}
interface Job {
  readonly needs?: string;
  readonly environment?: string;
  readonly steps: readonly Step[];
}
const parsed = parse(workflow) as {
  on: { push: { paths: readonly string[] } };
  jobs: Record<string, Job>;
};
const runs = (name: string) => parsed.jobs[name]!.steps.map((step) => step.run ?? "").join("\n");

describe("distributed-monolith payment-deploy.yml", () => {
  it("is the file actionlint 1.7.7 checked with no findings", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/distributed-monolith/payment-deploy.yml"),
    );
    const sha = createHash("sha256").update(file).digest("hex");
    expect(recorded).toBe(`version=1.7.7 result=no_findings sha256=${sha}`);
  });

  it("runs only for payment's code and contract", () => {
    expect(parsed.on.push.paths).toEqual(["services/payment/**", "contracts/payment/**"]);
  });

  it("asks can-i-deploy before the deploy and records the deployment after it", () => {
    expect(parsed.jobs["can-i-deploy"]!.needs).toBe("test");
    expect(runs("can-i-deploy")).toContain(
      'pact-broker can-i-deploy --pacticipant payment --version "$GITHUB_SHA" --to-environment production',
    );
    expect(parsed.jobs.deploy!.needs).toBe("can-i-deploy");
    expect(parsed.jobs.deploy!.environment).toBe("production");
    const deploy = runs("deploy");
    expect(deploy.indexOf("./deploy.sh payment")).toBeLessThan(
      deploy.indexOf("pact-broker record-deployment"),
    );
  });

  it("deploys no other service", () => {
    for (const other of ["order", "inventory", "shipping", "notify"])
      expect(workflow).not.toContain(other);
  });
});
