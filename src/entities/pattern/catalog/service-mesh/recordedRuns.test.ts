import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED, type CallsRow } from "@/entities/pattern/catalog/service-mesh/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/service-mesh/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
/** "calls=1000 failed=5 ..." as a record. */
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    (meta[key] ?? "").split(" ").map((pair) => {
      const eq = pair.indexOf("=");
      return [pair.slice(0, eq), pair.slice(eq + 1)];
    }),
  );
const callsRow = (key: string): CallsRow => {
  const row = fields(key);
  return {
    calls: Number(row.calls),
    failed: Number(row.failed),
    appAttempts: Number(row.app_attempts),
    backReceived: Number(row.back_received),
  };
};

describe("service-mesh recorded runs match results.tsv", () => {
  it("records the date, version and a valid sidecar config", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.envoy_image).toBe(RECORDED.envoyImage);
    expect(meta.envoy_version).toBe(RECORDED.envoyVersion);
    expect(meta.envoy_validate).toContain("OK");
  });

  it("copies the latency medians and the memory", () => {
    for (const [id, key] of [
      ["direct", "latency_direct"],
      ["mesh", "latency_mesh"],
      ["directAgain", "latency_direct_again"],
      ["meshAgain", "latency_mesh_again"],
    ] as const) {
      expect(Number(fields(key).p50_ms), id).toBe(RECORDED.latency[id].p50Ms);
      expect(Number(fields(key).p99_ms), id).toBe(RECORDED.latency[id].p99Ms);
      expect(Number(fields(key).errors), id).toBe(0);
    }
    expect(meta.memory_front_proxy).toBe(`${RECORDED.memoryMiB.frontProxy}MiB`);
    expect(meta.memory_back_proxy).toBe(`${RECORDED.memoryMiB.backProxy}MiB`);
    expect(meta.memory_back_app).toBe(`${RECORDED.memoryMiB.backApp}MiB`);
  });

  it("copies the mTLS checks", () => {
    expect(meta.mtls_no_cert).toBe(`no_cert="${RECORDED.mtls.noCert}"`);
    expect(meta.mtls_plain_http).toBe(`plain_http=${RECORDED.mtls.plainHttp}`);
    expect(fields("mtls_mesh_call").status).toBe(String(RECORDED.mtls.meshStatus));
    expect(meta.mtls_back_saw).toContain(RECORDED.mtls.backSawUri);
  });

  it("copies the retry runs and the sidecar counters", () => {
    expect(callsRow("flaky_direct")).toEqual(RECORDED.flaky.direct);
    expect(callsRow("flaky_mesh_retries0")).toEqual(RECORDED.flaky.meshRetries0);
    expect(callsRow("flaky_mesh_retries2")).toEqual(RECORDED.flaky.meshRetries2);
    expect(Number(meta.stats_upstream_rq_total)).toBe(RECORDED.stats.total);
    expect(Number(meta.stats_upstream_rq_retry)).toBe(RECORDED.stats.retry);
    expect(Number(meta.stats_upstream_rq_retry_success)).toBe(RECORDED.stats.retrySuccess);
    expect(callsRow("outage_direct_app2")).toEqual(RECORDED.outage.directApp2);
    expect(callsRow("outage_mesh_app0")).toEqual(RECORDED.outage.meshApp0);
    expect(callsRow("outage_mesh_app2")).toEqual(RECORDED.outage.meshApp2);
  });

  it("copies the timeout run", () => {
    expect(fields("slow_direct")).toMatchObject({
      status: String(RECORDED.slow.directStatus),
      ms: String(RECORDED.slow.directMs),
    });
    expect(fields("slow_mesh")).toMatchObject({
      status: String(RECORDED.slow.meshStatus),
      ms: String(RECORDED.slow.meshMs),
      back_received: String(RECORDED.slow.backReceived),
    });
  });
});
