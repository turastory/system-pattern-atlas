import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RIAK_RUN } from "@/entities/pattern/catalog/vector-clock/verifiedRun";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/vector-clock/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("vector clock recorded run matches results.tsv", () => {
  const rows = readResults();

  it("copies every step exactly", () => {
    expect(rows).toHaveLength(RIAK_RUN.steps.length);
    for (const step of RIAK_RUN.steps) {
      const row = rows.find((item) => item.step === step.step);
      expect(row, step.step).toMatchObject({
        case: step.case,
        actor: step.actor,
        statement: step.statement,
        status: step.status,
        value: step.value,
        vclock: step.vclock,
      });
    }
  });

  it("records the image and version", () => {
    for (const row of rows)
      expect(row).toMatchObject({
        date: RIAK_RUN.date,
        image: RIAK_RUN.image,
        server_version: RIAK_RUN.version,
      });
  });
});
