import { describe, expect, it } from "vitest";

import {
  CONSISTENCY_LEVELS,
  READ_REPAIRS,
  REPLICATION_DELAYS_MS,
  run,
  type Params,
} from "@/entities/pattern/catalog/eventual-consistency/simulation";
import {
  anomaliesUntil,
  laneTones,
  PLOT_MS,
  readKind,
  writerView,
} from "@/entities/pattern/catalog/eventual-consistency/stage";

const allParams = (): Params[] =>
  CONSISTENCY_LEVELS.flatMap((writeConsistency) =>
    CONSISTENCY_LEVELS.flatMap((readConsistency) =>
      REPLICATION_DELAYS_MS.flatMap((replicationDelayMs) =>
        READ_REPAIRS.map((readRepair) => ({
          writeConsistency,
          readConsistency,
          replicationDelayMs,
          readRepair,
        })),
      ),
    ),
  );

describe("eventual consistency stage helpers", () => {
  it("fits every control combination on the plot's time axis", () => {
    const longest = Math.max(...allParams().map((params) => run(params).endsAt));
    expect(longest).toBe(PLOT_MS);
  });

  it("counts the default run's stale reads and the reads that went back", () => {
    const trace = run({
      writeConsistency: "ONE",
      readConsistency: "ONE",
      replicationDelayMs: 600,
      readRepair: "BLOCKING",
    });
    expect(anomaliesUntil(trace, trace.endsAt)).toEqual({ reads: 26, stale: 9, back: 3 });
    const writerFirst = trace.reads.find((read) => read.client === "writer");
    expect(writerFirst && readKind(writerFirst)).toBe("back");
  });

  it("lights the writer's lane in the read's tone when it misses its own write", () => {
    const trace = run({
      writeConsistency: "ONE",
      readConsistency: "ONE",
      replicationDelayMs: 600,
      readRepair: "BLOCKING",
    });
    // The writer reads r3 at 400 ms, 100 ms after v1 was acknowledged.
    expect(laneTones(trace, 400).write.r3).toBe("fail");
    expect(writerView(trace, 250).pending?.applied).toBe(0);
    expect(writerView(trace, 400).acked?.value).toBe("v1");
  });
});
