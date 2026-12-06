import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import { PAGE_POLICIES } from "@/snippets/trace-sampling/sampling";
import config from "@/snippets/trace-sampling/tail-sampling.yaml?raw";

/*
 * research/verify/trace-sampling/run.sh runs `otelcol-contrib validate` on this file
 * (otel/opentelemetry-collector-contrib:0.166.0), which rejects unknown keys, and runs the same
 * policies (collector-tail.yaml, copied to evidence/) in the recorded tail sampling runs.
 */
const EVIDENCE = resolve(process.cwd(), "evidence/verify/trace-sampling");
const doc = parse(config);
const tail = doc.processors.tail_sampling;

describe("trace-sampling tail-sampling.yaml", () => {
  it("runs tail_sampling before batch", () => {
    expect(doc.service.pipelines.traces.processors).toEqual(["tail_sampling", "batch"]);
    expect(tail.decision_wait).toBe("10s");
    expect(tail.num_traces).toBe(50000);
  });

  it("has the policies sampling.ts applies", () => {
    expect(tail.policies.map((policy: { type: string }) => policy.type)).toEqual(
      PAGE_POLICIES.map((policy) => policy.type),
    );
    expect(tail.policies[0].status_code.status_codes).toEqual(["ERROR"]);
    expect(tail.policies[1].latency.threshold_ms).toBe(200);
    expect(tail.policies[2].probabilistic.sampling_percentage).toBe(1);
  });

  it("matches the policies of the recorded runs", () => {
    const run = parse(readFileSync(resolve(EVIDENCE, "collector-tail.yaml"), "utf8"));
    expect(run.processors.tail_sampling.policies).toEqual(tail.policies);
  });

  it("passed otelcol-contrib validate in the recorded run", () => {
    expect(readFileSync(resolve(EVIDENCE, "results.tsv"), "utf8")).toContain("validate\tVALID");
  });
});
