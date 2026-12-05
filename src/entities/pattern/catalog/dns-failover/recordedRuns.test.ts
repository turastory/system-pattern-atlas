import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/dns-failover/recordedRuns";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/dns-failover/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

const server = (name: string | undefined) => ({ a: 0, b: 1 })[name as "a" | "b"] ?? -1;

describe("dns failover recorded runs match results.tsv", () => {
  const rows = readResults();

  it("copies every request, TTL poll, probe and switch of every case", () => {
    for (const recorded of RECORDED.cases) {
      const own = rows.filter((row) => row.case === recorded.case);
      const of = (kind: string) => own.filter((row) => row.kind === kind);
      expect(recorded.requests).toEqual(
        of("req")
          .map((row) => [Math.round(Number(row.at_ms)), server(row.server), Number(row.value)])
          .sort((x, y) => (x[0] ?? 0) - (y[0] ?? 0)),
      );
      expect(recorded.ttls).toEqual(
        of("ttl").map((row) => [
          Math.round(Number(row.at_ms)),
          server(row.server),
          Number(row.value),
        ]),
      );
      expect(recorded.probes).toEqual(of("probe").map((row) => Math.round(Number(row.at_ms))));
      const sw = of("switch")[0];
      expect(recorded.switchAt).toEqual(sw ? Math.round(Number(sw.at_ms)) : null);
      const config = of("config")[0]?.note ?? "";
      expect(config).toContain(`ttl=${recorded.ttl} `);
      expect(config).toContain(`client=${recorded.client} `);
    }
    expect(RECORDED.cases.map((item) => item.case)).toEqual([
      ...new Set(rows.map((row) => row.case)),
    ]);
  });

  it("records the date and the BIND, Unbound and Go versions", () => {
    expect(rows[0]).toMatchObject({
      date: RECORDED.date,
      bind: RECORDED.bind,
      unbound: RECORDED.unbound,
      go: RECORDED.go,
    });
  });
});
