import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RUN } from "@/entities/pattern/catalog/trace-sampling/verifiedRun";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
const DIR = resolve(process.cwd(), "evidence/verify/trace-sampling");
const lines = readFileSync(resolve(DIR, "results.tsv"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const meta = Object.fromEntries(lines.filter((cells) => cells.length === 2));
function table(kind: string) {
  const rows = lines.filter((cells) => cells[0] === kind);
  const [header = [], ...data] = rows;
  return data.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}
const num = (value: string | undefined) => Number(value);

describe("trace-sampling recorded run matches results.tsv", () => {
  it("records the date, images, SDK version and a valid collector config", () => {
    expect(meta.date).toBe(RUN.date);
    expect(meta.go_image).toBe(RUN.goImage);
    expect(meta.otel_go).toBe(RUN.otelGo);
    expect(meta.collector_image).toBe(RUN.collectorImage);
    expect(meta.validate).toBe("VALID");
  });

  it("sent the same load in every scenario", () => {
    const loads = table("load");
    expect(loads).toHaveLength(RUN.scenarios.length);
    for (const load of loads) {
      expect(num(load.requests)).toBe(RUN.load.requests);
      expect(num(load.error)).toBe(RUN.load.error);
      expect(num(load.slow)).toBe(RUN.load.slow);
    }
  });

  it("copies what each scenario kept and the collector's peak memory", () => {
    const kept = table("kept");
    const memory = table("memory");
    for (const expected of RUN.scenarios) {
      const got = kept.find((row) => row.label === expected.name);
      expect(num(got?.spans)).toBe(expected.spans);
      expect(num(got?.bytes)).toBe(expected.bytes);
      expect(num(got?.request_traces)).toBe(expected.requestTraces);
      expect(num(got?.complete)).toBe(expected.complete);
      expect(num(got?.partial)).toBe(expected.partial);
      expect(num(got?.orphan_spans)).toBe(expected.orphanSpans);
      expect(num(got?.kept_error)).toBe(expected.keptError);
      expect(num(got?.kept_slow)).toBe(expected.keptSlow);
      const mem = memory.find((row) => row.label === expected.name);
      expect(num(mem?.peak_heap_mib)).toBe(expected.peakHeapMiB);
      expect(num(mem?.peak_rss_mib)).toBe(expected.peakRssMiB);
    }
  });

  it("copies the tail sampling processor's own counts", () => {
    const metrics = readFileSync(resolve(DIR, "metrics-tail5.txt"), "utf8");
    const value = (pattern: RegExp) => Number(metrics.match(pattern)?.[1]);
    const { tail5Policies: p } = RUN;
    expect(value(/decision="sampled",policy="errors",sampled="true"\} (\d+)/)).toBe(p.errors);
    expect(value(/decision="sampled",policy="slow",sampled="true"\} (\d+)/)).toBe(p.slow);
    expect(value(/decision="sampled",policy="baseline",sampled="true"\} (\d+)/)).toBe(p.baseline);
    expect(value(/global_count_traces_sampled\{decision="sampled",sampled="true"\} (\d+)/)).toBe(
      p.sampled,
    );
    expect(value(/sampling_trace_dropped_too_early (\d+)/)).toBe(p.droppedTooEarly);
  });
});
