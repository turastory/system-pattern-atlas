import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RUN } from "@/entities/pattern/catalog/distributed-tracing/verifiedRun";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
const DIR = resolve(process.cwd(), "evidence/verify/distributed-tracing");
const lines = readFileSync(resolve(DIR, "results.tsv"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const meta = Object.fromEntries(lines.filter((cells) => cells.length === 2));
/** Rows of one kind as objects, keyed by that kind's header row. */
function table(kind: string) {
  const rows = lines.filter((cells) => cells[0] === kind);
  const [header = [], ...data] = rows;
  return data.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}
const num = (value: string | undefined) => Number(value);
const of = (kind: string, label: string) => table(kind).filter((row) => row.label === label);

describe("distributed-tracing recorded run matches results.tsv", () => {
  it("records the date, images, SDK version and a valid collector config", () => {
    expect(meta.date).toBe(RUN.date);
    expect(meta.go_image).toBe(RUN.goImage);
    expect(meta.otel_go).toBe(RUN.otelGo);
    expect(meta.collector_image).toBe(RUN.collectorImage);
    expect(meta.jaeger_image).toBe(RUN.jaegerImage);
    expect(meta.validate).toBe("VALID");
  });

  it("copies the load and the propagated run", () => {
    const load = of("load", "propagated")[0];
    expect(num(load?.requests)).toBe(RUN.load.requests);
    expect(num(load?.slow)).toBe(RUN.load.slow);
    expect(num(load?.error)).toBe(RUN.load.error);
    const kept = of("kept", "propagated")[0];
    expect(num(kept?.spans)).toBe(RUN.propagated.spans);
    expect(num(kept?.bytes)).toBe(RUN.propagated.bytes);
    expect(num(kept?.request_traces)).toBe(RUN.propagated.requestTraces);
    expect(num(kept?.complete)).toBe(RUN.propagated.complete);
    const services = of("service", "propagated");
    for (const expected of RUN.propagated.services) {
      const got = services.find((row) => row.service === expected.service);
      expect(num(got?.p50_ms)).toBe(expected.p50Ms);
      expect(num(got?.p99_ms)).toBe(expected.p99Ms);
    }
    const self = of("selftime", "propagated");
    expect(self).toHaveLength(1);
    expect(self[0]?.top_span).toBe(RUN.propagated.selfTime.topSpan);
    expect(num(self[0]?.top_count)).toBe(RUN.propagated.selfTime.topCount);
    expect(num(self[0]?.slow_traces)).toBe(RUN.propagated.selfTime.slowTraces);
    expect(num(self[0]?.median_share)).toBe(RUN.propagated.selfTime.medianShare);
    expect(num(self[0]?.median_root_ms)).toBe(RUN.propagated.selfTime.medianRootMs);
    expect(num(self[0]?.median_ok_root_ms)).toBe(RUN.propagated.selfTime.medianOkRootMs);
    const links = of("links", "propagated")[0];
    expect(num(links?.batches)).toBe(RUN.propagated.links.batches);
    expect(num(links?.links)).toBe(RUN.propagated.links.links);
    expect(num(links?.resolved)).toBe(RUN.propagated.links.resolved);
    expect(num(links?.mean_links)).toBe(RUN.propagated.links.meanLinks);
  });

  it("copies the broken run", () => {
    const kept = of("kept", "broken")[0];
    expect(num(kept?.request_traces)).toBe(RUN.broken.requestTraces);
    expect(num(kept?.payments_rooted)).toBe(RUN.broken.paymentsRooted);
    const self = of("selftime", "broken");
    expect(self).toHaveLength(1);
    expect(self[0]?.top_span).toBe(RUN.broken.selfTime.topSpan);
    expect(num(self[0]?.top_count)).toBe(RUN.broken.selfTime.topCount);
    expect(num(self[0]?.median_share)).toBe(RUN.broken.selfTime.medianShare);
  });

  it("copies the Jaeger view of one slow request in each run", () => {
    const rows = table("jaeger");
    const propagated = rows.find((row) => row.scenario === "propagated");
    const broken = rows.find((row) => row.scenario === "broken");
    expect(num(propagated?.spans)).toBe(RUN.propagated.jaegerSpans);
    expect(propagated?.services).toBe("gateway orders payments");
    expect(num(broken?.spans)).toBe(RUN.broken.jaegerSpans);
    expect(broken?.services).toBe(RUN.broken.jaegerServices.join(" "));
    const trace = JSON.parse(readFileSync(resolve(DIR, "jaeger-broken.json"), "utf8")).data[0];
    expect(trace.spans).toHaveLength(RUN.broken.jaegerSpans);
  });

  it("copies every bench row", () => {
    const rows = table("bench");
    expect(rows).toHaveLength(RUN.bench.length);
    for (const expected of RUN.bench) {
      const got = rows.find((row) => row.case === expected.name);
      expect(num(got?.ns_per_span)).toBe(expected.nsPerSpan);
      expect(num(got?.allocs_per_span)).toBe(expected.allocsPerSpan);
    }
  });
});
