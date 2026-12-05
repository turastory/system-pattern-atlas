import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/virtual-ip-failover/recordedRuns";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/virtual-ip-failover/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

const node = (name: string | undefined) => ({ lb1: 0, lb2: 1 })[name as "lb1" | "lb2"] ?? -1;
const ms = (value: string | undefined) => Math.round(Number(value));

describe("virtual ip failover recorded runs match results.tsv", () => {
  const rows = readResults();

  it("copies every request, state, VIP poll, ARP entry and probe of every case", () => {
    for (const recorded of RECORDED.cases) {
      const own = rows.filter((row) => row.case === recorded.case);
      const of = (kind: string) => own.filter((row) => row.kind === kind);
      expect(recorded.requests).toEqual(of("req").map((row) => [ms(row.at_ms), node(row.node)]));
      expect(recorded.states).toEqual(
        of("state").map((row) => [ms(row.at_ms), node(row.node), row.value]),
      );
      expect(recorded.vips).toEqual(
        of("vip").map((row) => [ms(row.at_ms), node(row.node), Number(row.value)]),
      );
      expect(recorded.neighbors).toEqual(of("neigh").map((row) => [ms(row.at_ms), node(row.node)]));
      expect(recorded.arps).toEqual(of("arp").map((row) => [ms(row.at_ms), Number(row.value)]));
      const config = of("config")[0]?.note ?? "";
      expect(config).toContain(`advert_int=${recorded.advertInt} `);
      expect(config).toContain(`fault=${recorded.fault} `);
    }
    expect(RECORDED.cases.map((item) => item.case)).toEqual([
      ...new Set(rows.map((row) => row.case)),
    ]);
  });

  it("records the date and the keepalived and Go versions", () => {
    expect(rows[0]).toMatchObject({
      date: RECORDED.date,
      keepalived: RECORDED.keepalived,
      go: RECORDED.go,
    });
  });
});
