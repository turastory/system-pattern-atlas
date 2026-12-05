import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/multi-az/recordedRuns";
import { ZONES } from "@/entities/pattern/catalog/multi-az/simulation";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/multi-az/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

const zone = (name: string | undefined) => ZONES.indexOf(`zone-${name}` as (typeof ZONES)[number]);

describe("multi-az recorded runs match results.tsv", () => {
  const rows = readResults();

  it("copies every request, pod change, endpoint change and event of every case", () => {
    for (const recorded of RECORDED.cases) {
      const own = rows.filter((row) => row.case === recorded.case);
      const of = (kind: string) => own.filter((row) => row.kind === kind);
      expect(recorded.requests).toEqual(
        of("req").map((row) => [
          Math.round(Number(row.at_ms)) + 0,
          zone(row.zone),
          Number(row.status),
          Math.round(Number(row.ms)),
        ]),
      );
      expect(recorded.pods.map((pod) => pod[0])).toEqual(
        of("pod").map((row) => Math.round(Number(row.at_ms)) + 0),
      );
      expect(recorded.endpoints.map(([at, pods]) => [at, pods.length])).toEqual(
        of("eps").map((row) => [
          Math.round(Number(row.at_ms)) + 0,
          row.note === "-" ? 0 : (row.note ?? "").split(",").length,
        ]),
      );
      expect(recorded.events.map((event) => event[1])).toEqual(of("event").map((row) => row.note));
      const config = of("config")[0]?.note ?? "";
      expect(config).toContain(`replicas=${recorded.replicas} `);
      expect(config).toContain(`placement=${recorded.placement} `);
    }
    expect(RECORDED.cases.map((item) => item.case)).toEqual([
      ...new Set(rows.map((row) => row.case)),
    ]);
  });

  it("records the date, image, Kubernetes and Go versions", () => {
    expect(rows[0]).toMatchObject({
      date: RECORDED.date,
      image: RECORDED.image,
      kubernetes: RECORDED.kubernetes,
      go: RECORDED.go,
    });
  });
});
