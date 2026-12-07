import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/l4-l7-load-balancer/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const lines = readFileSync(
  resolve(process.cwd(), "evidence/verify/l4-l7-load-balancer/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const meta = Object.fromEntries(lines.filter((cells) => cells.length === 2));
const header = lines.find((cells) => cells[0] === "scenario") ?? [];
const rows = Object.fromEntries(
  lines
    .filter((cells) => cells.length === header.length && cells[0] !== "scenario")
    .map((cells) => [
      cells[0],
      Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
    ]),
);
const numbers = (text: string | undefined) => (text ?? "").split(",").map(Number);

describe("l4-l7 recorded runs match results.tsv", () => {
  it("records the date, image and retry overflow counters", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.envoy_image).toBe(RECORDED.envoyImage);
    expect(Number(meta.retry_overflow_fail_l7_retry)).toBe(RECORDED.retryOverflow);
    expect(Number(meta.retry_overflow_fail_l7_retry_serial)).toBe(RECORDED.retryOverflowSerial);
  });

  it("copies every scenario row", () => {
    expect(Object.keys(rows).toSorted()).toEqual(Object.keys(RECORDED.rows).toSorted());
    for (const [scenario, expected] of Object.entries(RECORDED.rows)) {
      const got = rows[scenario];
      expect(numbers(got?.requests_abc), scenario).toEqual(expected.requests);
      expect(numbers(got?.conns_abc), scenario).toEqual(expected.conns);
      expect(Number(got?.failed), scenario).toBe(expected.failed);
      expect(Number(got?.p50_ms), scenario).toBe(expected.p50Ms);
      expect(Number(got?.p99_ms), scenario).toBe(expected.p99Ms);
      expect(got?.peer_seen, scenario).toBe(expected.peer);
      expect(got?.xff, scenario).toBe(expected.xff);
    }
  });

  it("failed every retry that overflowed Envoy's retry circuit breaker", () => {
    expect(RECORDED.rows["fail-l7-retry"].failed).toBe(RECORDED.retryOverflow);
  });
});
