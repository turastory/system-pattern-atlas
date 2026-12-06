import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import script from "@/snippets/coordinated-omission/open-vs-closed.k6.js?raw";

/*
 * research/verify/coordinated-omission/run.sh runs this script with `k6 run` (grafana/k6, k6
 * v2.4.0) against the recorded run's server and keeps k6's summary. Executor and option names:
 * https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/constant-arrival-rate/
 */
const SUMMARY = resolve(process.cwd(), "evidence/verify/coordinated-omission/k6-summary.txt");

describe("open-vs-closed.k6.js", () => {
  it("offers the same 500 requests/s as a closed and an open model", () => {
    expect(script).toContain('executor: "constant-vus"');
    expect(script).toContain("vus: 4");
    expect(script).toContain("const SLOT_S = 4 / 500;");
    expect(script).toContain('executor: "constant-arrival-rate"');
    expect(script).toContain("rate: 500");
    expect(script).toContain('timeUnit: "1s"');
    expect(script).toMatch(/preAllocatedVUs: \d+/);
  });

  it("reports latency per scenario", () => {
    expect(script).toContain('"http_req_duration{scenario:closed}"');
    expect(script).toContain('"http_req_duration{scenario:open}"');
    expect(script).toContain('"p(99.9)"');
  });

  it("ran on k6 with both scenarios measured and no failed requests", () => {
    const summary = readFileSync(SUMMARY, "utf8");
    expect(summary).toMatch(/\{ scenario:closed \}\.*: avg=/);
    expect(summary).toMatch(/\{ scenario:open \}\.*: avg=/);
    expect(summary).toMatch(/http_req_failed\.*: 0\.00%/);
  });
});
