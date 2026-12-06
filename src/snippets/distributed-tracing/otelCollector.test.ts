import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/distributed-tracing/otel-collector.yaml?raw";

/*
 * research/verify/distributed-tracing/run.sh runs `otelcol-contrib validate` on this file
 * (otel/opentelemetry-collector-contrib:0.166.0), which checks the config without running the
 * collector, and records the result in results.tsv.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/distributed-tracing/results.tsv");
const doc = parse(config);

describe("distributed-tracing otel-collector.yaml", () => {
  it("receives OTLP over gRPC and HTTP on the standard ports", () => {
    expect(doc.receivers.otlp.protocols.grpc.endpoint).toBe("0.0.0.0:4317");
    expect(doc.receivers.otlp.protocols.http.endpoint).toBe("0.0.0.0:4318");
  });

  it("runs memory_limiter before batch and sends traces to Jaeger over OTLP", () => {
    const pipeline = doc.service.pipelines.traces;
    expect(pipeline.processors).toEqual(["memory_limiter", "batch"]);
    expect(pipeline.exporters).toEqual(["otlp/jaeger"]);
    expect(doc.exporters["otlp/jaeger"].endpoint).toBe("jaeger:4317");
  });

  it("passed otelcol-contrib validate in the recorded run", () => {
    expect(readFileSync(RESULTS, "utf8")).toContain("validate\tVALID");
  });
});
