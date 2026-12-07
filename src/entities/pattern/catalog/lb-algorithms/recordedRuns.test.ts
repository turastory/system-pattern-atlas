import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/lb-algorithms/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const lines = readFileSync(
  resolve(process.cwd(), "evidence/verify/lb-algorithms/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const meta = Object.fromEntries(lines.filter((cells) => cells.length === 2));
const tables = (first: string) => {
  const header = lines.find((cells) => cells[0] === first) ?? [];
  return Object.fromEntries(
    lines
      .filter(
        (cells) =>
          cells.length === header.length &&
          cells[0] !== first &&
          /^(nginx|envoy)-/.test(cells[0] ?? ""),
      )
      .map((cells) => [
        cells[0],
        Object.fromEntries(header.map((name, i) => [name, cells[i] ?? ""])),
      ]),
  );
};
const load = tables("scenario");
const keys = tables("keys");
const numbers = (text: string | undefined) => (text ?? "").split(",").map(Number);

describe("lb-algorithms recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.nginx_version).toBe(RECORDED.nginxVersion);
    expect(meta.envoy_image).toBe(RECORDED.envoyImage);
    expect(meta.envoy_validate).toContain("OK");
  });

  it("copies every load row", () => {
    expect(Object.keys(load).toSorted()).toEqual(Object.keys(RECORDED.load).toSorted());
    for (const [scenario, expected] of Object.entries(RECORDED.load)) {
      const got = load[scenario];
      expect(Number(got?.requests), scenario).toBe(RECORDED.requests);
      expect(numbers(got?.requests_abcd), scenario).toEqual(expected.requests);
      expect(numbers(got?.max_inflight_abcd), scenario).toEqual(expected.maxInFlight);
      expect(Number(got?.p50_ms), scenario).toBe(expected.p50Ms);
      expect(Number(got?.p99_ms), scenario).toBe(expected.p99Ms);
      expect(Number(got?.errors), scenario).toBe(0);
    }
  });

  it("copies every key remapping row", () => {
    expect(Object.keys(keys).toSorted()).toEqual(Object.keys(RECORDED.keys).toSorted());
    for (const [scenario, expected] of Object.entries(RECORDED.keys)) {
      expect(Number(keys[scenario]?.moved_share), scenario).toBe(expected.moved);
      expect(Number(keys[scenario]?.to_new_share), scenario).toBe(expected.toNew);
    }
  });
});
