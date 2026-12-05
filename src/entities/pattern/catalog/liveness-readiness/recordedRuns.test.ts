import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/liveness-readiness/recordedRuns";
import { PATHS } from "@/entities/pattern/catalog/liveness-readiness/simulation";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/liveness-readiness/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

const ms = (value: string | undefined) => Math.round(Number(value));

describe("liveness-readiness recorded runs match results.tsv", () => {
  const rows = readResults();

  it("copies every start, probe, pod state and endpoint change of every case", () => {
    for (const recorded of RECORDED.cases) {
      const own = rows.filter((row) => row.case === recorded.case);
      const pods = [...new Set(own.filter((row) => row.pod).map((row) => row.pod ?? ""))].sort();
      const of = (kind: string) => own.filter((row) => row.kind === kind);
      expect(recorded.pods).toBe(pods.length);
      expect(recorded.starts).toEqual(
        of("start").map((row) => [ms(row.at_ms), pods.indexOf(row.pod ?? "")]),
      );
      expect(recorded.probes).toEqual(
        of("probe")
          .filter((row) => PATHS.includes(row.what as (typeof PATHS)[number]))
          .map((row) => [
            ms(row.at_ms),
            pods.indexOf(row.pod ?? ""),
            PATHS.indexOf(row.what as (typeof PATHS)[number]),
            row.value === "hang" ? 0 : Number(row.value),
          ]),
      );
      expect(recorded.states.map((state) => [state[0], state[1], state[3]])).toEqual(
        of("pod").map((row) => [
          ms(row.at_ms),
          pods.indexOf(row.pod ?? ""),
          Number(/restarts=(\d+)/.exec(row.what ?? "")?.[1]),
        ]),
      );
      expect(recorded.endpoints.map((item) => item[0])).toEqual(
        of("eps").map((row) => ms(row.at_ms)),
      );
    }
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
