import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/static-stability/recordedRuns";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/static-stability/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

const ZONES = ["a", "b", "c"];

describe("static stability recorded runs match results.tsv", () => {
  const rows = readResults();

  it("copies every request, pod change, endpoint change and event of every case", () => {
    for (const recorded of RECORDED.cases) {
      const own = rows.filter((row) => row.case === recorded.case);
      const of = (kind: string) => own.filter((row) => row.kind === kind);
      expect(recorded.requests).toEqual(
        of("req").map((row) => [
          Math.round(Number(row.at_ms)) + 0,
          ZONES.indexOf(row.zone ?? ""),
          Number(row.status),
          Math.round(Number(row.ms)),
        ]),
      );
      expect(recorded.pods.map((pod) => pod[0])).toEqual(
        of("pod").map((row) => Math.round(Number(row.at_ms)) + 0),
      );
      expect(recorded.endpoints.map((entry) => entry[0])).toEqual(
        of("eps").map((row) => Math.round(Number(row.at_ms)) + 0),
      );
      expect(recorded.events.map((event) => event[1])).toEqual(of("event").map((row) => row.note));
      const config = of("config")[0]?.note ?? "";
      expect(config).toContain(`replicas=${recorded.replicas} `);
      expect(config).toContain(`rps_per_pod=${recorded.rpsPerPod} `);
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
