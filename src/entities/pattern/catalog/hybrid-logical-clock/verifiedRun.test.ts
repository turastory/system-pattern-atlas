import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { CRDB_RUN, shortHlc } from "@/entities/pattern/catalog/hybrid-logical-clock/verifiedRun";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/hybrid-logical-clock/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("hybrid logical clock recorded run matches results.tsv", () => {
  const rows = readResults();

  it("copies every step exactly", () => {
    for (const step of CRDB_RUN.steps) {
      const row = rows.find((item) => item.step === step.step);
      expect(row, step.step).toMatchObject({
        session: step.session,
        statement: step.statement,
        result: "ok",
        value: step.value,
      });
    }
  });

  it("records the image, version and both timestamps", () => {
    expect(rows[0]).toMatchObject({ date: CRDB_RUN.date, image: CRDB_RUN.image });
    expect(rows[0]?.server_version).toContain(CRDB_RUN.version);
    expect(rows.find((row) => row.step === "check")).toMatchObject({
      result: "same-wall-logical+1",
      value: `t1=${CRDB_RUN.t1} t2=${CRDB_RUN.t2}`,
    });
  });

  it("shows the same wall time with logical 0 and 1", () => {
    expect(CRDB_RUN.t1.split(".")[0]).toBe(CRDB_RUN.t2.split(".")[0]);
    expect(shortHlc(CRDB_RUN.t2)).toBe("…5567450.0000000001");
  });
});
