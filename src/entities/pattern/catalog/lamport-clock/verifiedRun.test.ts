import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  DRIFT_ERROR,
  MONGO_RUN,
  type ClusterTimeStep,
} from "@/entities/pattern/catalog/lamport-clock/verifiedRun";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/lamport-clock/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("Lamport clock recorded run matches results.tsv", () => {
  const rows = readResults();

  it("copies every step exactly", () => {
    for (const step of MONGO_RUN.steps as readonly ClusterTimeStep[]) {
      const row = rows.find((item) => item.step === step.step);
      expect(row, step.step).toMatchObject({
        statement: step.statement,
        result: step.result,
        sent_offset_s: step.sent ? String(step.sent.offsetS) : "",
        sent_i: step.sent ? String(step.sent.i) : "",
        time_offset_s: step.time ? String(step.time.offsetS) : "",
        time_i: step.time ? String(step.time.i) : "",
      });
    }
  });

  it("records the image, version, drift limit and the rejection", () => {
    expect(rows[0]).toMatchObject({
      date: MONGO_RUN.date,
      image: MONGO_RUN.image,
      server_version: MONGO_RUN.version,
      note: String(MONGO_RUN.driftLimitS),
    });
    const rejected = rows.find((row) => row.step === "5")?.note ?? "";
    expect(rejected.startsWith(DRIFT_ERROR)).toBe(true);
    expect(rejected).toContain("is too far from this node's wall clock time");
  });
});
