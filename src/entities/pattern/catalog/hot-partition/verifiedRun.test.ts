import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { REDIS_RUN } from "@/entities/pattern/catalog/hot-partition/verifiedRun";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/hot-partition/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => line.split("\t"));
const value = (scenario: string, item: string) =>
  rows.find(([first, second]) => first === scenario && second === item)?.[2];

describe("hot partition recorded run matches results.tsv", () => {
  it("records the image, version, date and load", () => {
    expect(value("env", "image")).toBe(REDIS_RUN.image);
    expect(value("env", "version")).toBe(REDIS_RUN.version);
    expect(value("env", "date")).toBe(REDIS_RUN.date);
    expect(value("env", "rate")).toBe(String(REDIS_RUN.ratePerSecond));
    expect(value("env", "suffixes")).toBe(String(REDIS_RUN.suffixes));
  });

  it("puts the hot key on the second master", () => {
    expect(value("map", "item:42")).toBe(`${REDIS_RUN.hotMaster}:6379`);
    expect(REDIS_RUN.masters[1]).toBe(REDIS_RUN.hotMaster);
  });

  it("counts the suffixed keys on each master", () => {
    REDIS_RUN.masters.forEach((master, index) =>
      expect(
        rows.filter(
          ([first, second, third]) =>
            first === "map" && second?.startsWith("item:42#") && third === `${master}:6379`,
        ),
      ).toHaveLength(REDIS_RUN.suffixesPerMaster[index] ?? -1),
    );
  });

  it("copies the INCR count of every master", () => {
    for (const result of REDIS_RUN.results)
      REDIS_RUN.masters.forEach((master, index) =>
        expect(Number(value(result.scenario, `server-incr:${master}`))).toBe(
          result.incrPerMaster[index],
        ),
      );
  });

  it("copies the latencies", () => {
    expect(Number(value("uniform", "all:p50_ms"))).toBe(1.4);
    expect(Number(value("uniform", "all:p99_ms"))).toBe(826.5);
    expect(Number(value("hot", "hot-key:p50_ms"))).toBe(2628.4);
    expect(Number(value("hot", "hot-key:p99_ms"))).toBe(7441.7);
    expect(Number(value("split", "hot-key:p50_ms"))).toBe(1.2);
    expect(Number(value("split", "hot-key:p99_ms"))).toBe(298.8);
    const { coldOnHotMaster, coldElsewhere } = REDIS_RUN.hotScenario;
    expect(Number(value("hot", "cold-on-hot-node:p50_ms"))).toBe(coldOnHotMaster.p50Ms);
    expect(Number(value("hot", "cold-on-hot-node:p99_ms"))).toBe(coldOnHotMaster.p99Ms);
    expect(Number(value("hot", "cold-elsewhere:p50_ms"))).toBe(coldElsewhere.p50Ms);
    expect(Number(value("hot", "cold-elsewhere:p99_ms"))).toBe(coldElsewhere.p99Ms);
  });

  it("matches the elapsed time in the run log", () => {
    const log = readFileSync(
      resolve(process.cwd(), "evidence/verify/hot-partition/last-run.txt"),
      "utf8",
    );
    expect(log).toContain(`STEP hot done elapsed=${REDIS_RUN.hotScenario.elapsedSeconds}.0s`);
  });
});
