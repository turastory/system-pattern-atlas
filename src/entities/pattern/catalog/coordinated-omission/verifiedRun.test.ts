import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RUN, type Measured } from "@/entities/pattern/catalog/coordinated-omission/verifiedRun";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const DIR = resolve(process.cwd(), "evidence/verify/coordinated-omission");
const lines = readFileSync(resolve(DIR, "results.tsv"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const meta = Object.fromEntries(
  lines.filter((cells) => cells.length === 2).map(([key, value]) => [key, value?.trim()]),
);
function rows(kind: string) {
  const [header = [], ...data] = lines.filter((cells) => cells[0] === kind);
  return data.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}
const summary = (scenario: string) => rows("summary").find((row) => row.scenario === scenario);
/** k6's "p(99)=820.74ms count=20001" pairs, as recorded. */
const k6 = (line: string | undefined) =>
  Object.fromEntries(
    (line ?? "")
      .split(" ")
      .filter(Boolean)
      .map((pair) => pair.split("=")),
  );

describe("coordinated omission recorded runs match results.tsv", () => {
  it("records the date, images and versions", () => {
    expect(meta.date).toBe(RUN.date);
    expect(meta.go_image).toBe(RUN.goImage);
    expect(meta.go_version).toBe(RUN.goVersion);
    expect(meta.k6_version).toBe(RUN.k6Version);
  });

  it("copies every latlab summary", () => {
    const cases: [string, Measured][] = [
      ["open-intended", RUN.openIntended],
      ["pool-intended", RUN.poolIntended],
      ["pool-send", RUN.poolSend],
      ["closed-raw", RUN.closedRaw],
      ["closed-corrected", RUN.closedCorrected],
    ];
    for (const [scenario, expected] of cases) {
      const got = summary(scenario);
      expect(Number(got?.count), scenario).toBe(expected.count);
      expect(Number(got?.mean_ms), scenario).toBe(expected.meanMs);
      expect(Number(got?.p50_ms), scenario).toBe(expected.p50Ms);
      expect(Number(got?.p90_ms), scenario).toBe(expected.p90Ms);
      expect(Number(got?.p99_ms), scenario).toBe(expected.p99Ms);
      expect(Number(got?.p999_ms), scenario).toBe(expected.p999Ms);
      expect(Number(got?.max_ms), scenario).toBe(expected.maxMs);
      expect(Number(got?.over_50ms), scenario).toBe(expected.over50);
    }
  });

  it("copies the hdrhistogram-go correction", () => {
    const got = rows("hdr")[0];
    expect(got?.version).toBe(RUN.hdrVersion);
    expect(Number(got?.count)).toBe(RUN.closedHdr.count);
    expect(Number(got?.p99_ms)).toBe(RUN.closedHdr.p99Ms);
    expect(Number(got?.p999_ms)).toBe(RUN.closedHdr.p999Ms);
    expect(Number(got?.interval_ms)).toBe(RUN.closedHdr.intervalMs);
  });

  it("copies the k6 lines and its peak VUs", () => {
    const closed = k6(meta.k6_closed);
    const open = k6(meta.k6_open);
    expect(closed["p(99)"]).toBe(`${RUN.k6Closed.p99Ms}ms`);
    expect(Number(closed.count)).toBe(RUN.k6Closed.count);
    expect(closed["p(99.9)"]).toBe(RUN.k6Closed.p999);
    expect(open["p(99)"]).toBe(`${RUN.k6Open.p99Ms}ms`);
    expect(Number(open.count)).toBe(RUN.k6Open.count);
    expect(open["p(99.9)"]).toBe(RUN.k6Open.p999);
    const summaryText = readFileSync(resolve(DIR, "k6-summary.txt"), "utf8");
    expect(summaryText).toMatch(new RegExp(`vus\\.+: \\d+ +min=\\d+ +max=${RUN.k6PeakVus}`));
  });

  it("leaves one slow record per closed loop per pause", () => {
    expect(RUN.closedRaw.over50).toBe(4 * 2);
  });
});
