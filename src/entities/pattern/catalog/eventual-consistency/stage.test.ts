import { describe, expect, it } from "vitest";

import { run } from "@/entities/pattern/catalog/eventual-consistency/simulation";
import {
  anomaliesUntil,
  laneTones,
  readKind,
  writerView,
} from "@/entities/pattern/catalog/eventual-consistency/stage";

describe("eventual consistency stage helpers", () => {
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
