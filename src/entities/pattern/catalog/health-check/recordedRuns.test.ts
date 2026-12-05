import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/health-check/recordedRuns";
import { HOSTS } from "@/entities/pattern/catalog/health-check/simulation";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/health-check/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

const host = (name: string | undefined) => HOSTS.indexOf(name as (typeof HOSTS)[number]);

describe("health check recorded runs match results.tsv", () => {
  const rows = readResults();

  it("copies every request, probe and health flag of every case", () => {
    for (const recorded of RECORDED.cases) {
      const own = rows.filter((row) => row.case === recorded.case);
      const of = (kind: string) => own.filter((row) => row.kind === kind);
      expect(recorded.requests).toEqual(
        of("req").map((row) => [
          Math.round(Number(row.at_ms)),
          host(row.host),
          row.what === "write" ? 1 : 0,
          Number(row.status),
        ]),
      );
      expect(recorded.probes).toEqual(
        of("probe").map((row) => [
          Math.round(Number(row.at_ms)),
          host(row.host),
          Number(row.status),
          Number(row.ms),
        ]),
      );
      expect(recorded.flags).toEqual(
        of("flag").map((row) => [
          Math.round(Number(row.at_ms)),
          host(row.host),
          row.note === "healthy" ? 1 : 0,
        ]),
      );
      const config = of("config")[0]?.note ?? "";
      expect(config).toContain(`path=${recorded.path} `);
      expect(config).toContain(`unhealthy_threshold=${recorded.unhealthyThreshold} `);
      expect(config).toContain(`panic=${recorded.panicThreshold} `);
    }
    expect(RECORDED.cases.map((item) => item.case)).toEqual([
      ...new Set(rows.map((row) => row.case)),
    ]);
  });

  it("records the date, image, Envoy and Go versions", () => {
    expect(rows[0]).toMatchObject({
      date: RECORDED.date,
      image: RECORDED.image,
      envoy: RECORDED.envoy,
      go: RECORDED.go,
    });
  });
});
