import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/dns-resolution/recordedRuns";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/dns-resolution/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("dns resolution recorded runs match results.tsv", () => {
  const rows = readResults();
  const of = (kase: string, kind: string, source?: string) =>
    rows.filter(
      (row) => row.case === kase && row.kind === kind && (!source || row.source === source),
    );
  const ab = (value: string | undefined) => (value === "b" ? 1 : 0);

  it("copies the walk's digs and upstream queries", () => {
    expect(RECORDED.walk.digs).toEqual(
      of("walk", "dig").map((row) => [row.source, Number(row.at_ms), Number(row.value)]),
    );
    expect(RECORDED.walk.upstream.map((query) => [query[0], query[2]])).toEqual(
      of("walk", "upstream").map((row) => [Number(row.at_ms), row.value]),
    );
  });

  it("copies every poll and lookup around the record change", () => {
    expect(RECORDED.stale.resolver.map((poll) => [poll[0], poll[1]])).toEqual(
      of("stale", "poll", "resolver").map((row) => [Number(row.at_ms), ab(row.value)]),
    );
    expect(RECORDED.stale.java).toEqual(
      of("stale", "look", "java").map((row) => [Number(row.at_ms), ab(row.value)]),
    );
    expect(RECORDED.stale.asked.go).toBe(Number(of("stale", "asked", "go")[0]?.value));
    expect(RECORDED.negative.upstream).toEqual(
      of("negative", "upstream").map((row) => Number(row.at_ms)),
    );
  });

  it("copies the queries of every ndots lookup", () => {
    for (const lookup of RECORDED.ndots)
      expect(lookup.queries).toEqual(
        of("ndots", "query", lookup.tool)
          .filter((row) => Number(row.at_ms) === lookup.at)
          .map((row) => row.value),
      );
  });

  it("records the date and versions", () => {
    expect(rows[0]).toMatchObject({
      date: RECORDED.date,
      bind: RECORDED.bind,
      unbound: RECORDED.unbound,
      go: RECORDED.go,
      java: RECORDED.java,
    });
  });
});
