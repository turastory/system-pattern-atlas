import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/cell-based-architecture/recordedRuns";
import { HOSTS } from "@/entities/pattern/catalog/cell-based-architecture/simulation";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/cell-based-architecture/results.tsv"),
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
const ms = (value: string | undefined) => Math.round(Number(value));

describe("cell-based architecture recorded runs match results.tsv", () => {
  const rows = readResults();

  it("copies every request, crash, restart, version and deploy step of every case", () => {
    for (const recorded of RECORDED.cases) {
      const own = rows.filter((row) => row.case === recorded.case);
      const of = (kind: string) => own.filter((row) => row.kind === kind);
      expect(recorded.requests).toEqual(
        of("req").map((row) => [
          ms(row.at_ms),
          Number(row.tenant?.slice(1)),
          host(row.host),
          Number(row.status),
        ]),
      );
      expect(recorded.poison).toEqual(
        of("poison").map((row) => [ms(row.at_ms), Number(row.status)]),
      );
      expect(recorded.crashes).toEqual(of("crash").map((row) => [ms(row.at_ms), host(row.host)]));
      expect(recorded.starts).toEqual(of("start").map((row) => [ms(row.at_ms), host(row.host)]));
      expect(recorded.versions).toEqual(
        of("version").map((row) => [ms(row.at_ms), host(row.host), row.note === "bad" ? 1 : 0]),
      );
      expect(recorded.deploys).toEqual(
        of("deploy").map((row) => {
          const [step = "", seen = "0"] = (row.note ?? "").split(" ");
          return [ms(row.at_ms), row.host, step, Number(seen)];
        }),
      );
      const config = of("config")[0]?.note ?? "";
      expect(config).toContain(`topology=${recorded.topology} `);
      expect(config).toContain(`fault=${recorded.fault} `);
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
