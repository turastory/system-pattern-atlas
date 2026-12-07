import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/service-discovery/recordedRuns";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/service-discovery/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

const SERVER: Record<string, number> = { "-": -1, a: 0, b: 1, c: 2 };
const set = (value: string | undefined) =>
  !value || value === "-" ? [] : value.split(",").map((name) => SERVER[name] ?? -1);

describe("service discovery recorded runs match results.tsv", () => {
  const rows = readResults();

  it("copies every request, list, poll and event of every case", () => {
    for (const recorded of RECORDED.cases) {
      const own = rows.filter((row) => row.case === recorded.case);
      const of = (kind: string, source?: string) =>
        own.filter((row) => row.kind === kind && (!source || row.source === source));
      expect(recorded.requests).toEqual(
        of("req")
          .map((row) => [Number(row.at_ms), SERVER[row.value ?? ""] ?? -1, Number(row.note)])
          .sort((x, y) => (x[0] ?? 0) - (y[0] ?? 0)),
      );
      expect(recorded.lists).toEqual(of("list").map((row) => [Number(row.at_ms), set(row.value)]));
      expect(recorded.consul).toEqual(
        of("poll", "consul").map((row) => [Number(row.at_ms), set(row.value)]),
      );
      expect(recorded.events).toEqual(of("event").map((row) => [Number(row.at_ms), row.value]));
      expect(of("config")[0]?.note).toContain(`mode=${recorded.mode} `);
    }
    expect(RECORDED.cases.map((item) => item.case)).toEqual([
      ...new Set(rows.map((row) => row.case)),
    ]);
  });

  it("records the date and the Consul, Unbound and Go versions", () => {
    expect(rows[0]).toMatchObject({
      date: RECORDED.date,
      consul: RECORDED.consul,
      unbound: RECORDED.unbound,
      go: RECORDED.go,
    });
  });
});
