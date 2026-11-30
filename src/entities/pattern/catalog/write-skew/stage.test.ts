import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/write-skew/copy";
import { findRun } from "@/entities/pattern/catalog/write-skew/simulation";
import { laneSteps } from "@/entities/pattern/catalog/write-skew/stage";
import { VERIFIED } from "@/entities/pattern/catalog/write-skew/verifiedRuns";

describe("write skew lanes", () => {
  it("labels a skipped write with what the session read, and a wait with its end", () => {
    const run = findRun(VERIFIED, {
      db: "mysql",
      scenario: "doctors",
      isolation: "REPEATABLE READ",
      lockingRead: true,
    });
    const lanes = laneSteps(run, 8, COPY.en);
    expect(lanes[3]?.text).toBe("SELECT … WHERE on_call FOR UPDATE  [waited until step 7, 1 row]");
    expect(lanes[5]?.text).toBe("UPDATE … 'Bob' off  [skipped: read 1, condition false]");
    expect(laneSteps(run, 5, COPY.en)[3]).toMatchObject({
      text: expect.stringContaining("[waiting]"),
      tone: "warn",
    });
  });
});
