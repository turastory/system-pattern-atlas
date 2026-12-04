import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { MONGO_RUN, WAIT_ERROR } from "@/entities/pattern/catalog/causal-consistency/verifiedRun";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/causal-consistency/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("causal consistency recorded run matches results.tsv", () => {
  const rows = readResults();

  it("copies every step exactly", () => {
    for (const step of MONGO_RUN.steps) {
      const row = rows.find((item) => item.step === step.step);
      expect(row, step.step).toMatchObject({
        session: step.session,
        node: step.node,
        statement: step.statement,
        result: step.result,
        value: step.value,
        invoked_ms: String(step.invokedMs),
        responded_ms: String(step.respondedMs),
      });
    }
  });

  it("records the image, version and the timeout error", () => {
    expect(rows[0]).toMatchObject({
      date: MONGO_RUN.date,
      image: MONGO_RUN.image,
      server_version: MONGO_RUN.version,
    });
    expect(rows.find((row) => row.step === "5")?.note).toMatch(new RegExp(`^${WAIT_ERROR}`));
    expect(rows.find((row) => row.step === "5")?.note).toContain("operation exceeded time limit");
  });

  it("answers the waiting read only after m3 is unlocked", () => {
    const unlock = MONGO_RUN.steps.find((step) => step.step === "7")!;
    const read = MONGO_RUN.steps.find((step) => step.step === "6")!;
    expect(unlock.invokedMs).toBeGreaterThan(read.invokedMs);
    expect(read.respondedMs).toBeGreaterThanOrEqual(unlock.invokedMs);
  });
});
