import { describe, expect, it } from "vitest";

import { measure, meets, worstCaseRpoMs } from "@/snippets/rto-rpo/recoveryObjectives";

const writes = (...ackedAt: number[]) =>
  ackedAt.map((at, index) => ({ id: index + 1, ackedAt: at }));

describe("measure", () => {
  it("counts downtime from the failure to the first write that succeeds again", () => {
    const result = measure({
      failedAt: 1_000,
      servingAgainAt: 4_500,
      acked: writes(100, 200),
      recovered: new Set([1, 2]),
    });
    expect(result).toEqual({ rtoMs: 3_500, lostWrites: 0, rpoMs: 0 });
  });

  it("turns the lost writes into time back to the last write that survived", () => {
    // Writes 3, 4 and 5 were acknowledged but the backup only has 1 and 2.
    const result = measure({
      failedAt: 1_000,
      servingAgainAt: null,
      acked: writes(100, 300, 600, 800, 950, 1_200),
      recovered: new Set([1, 2]),
    });
    expect(result.lostWrites).toBe(3);
    expect(result.rpoMs).toBe(700);
    expect(result.rtoMs).toBe(Infinity);
  });

  it("ignores writes acknowledged after the failure", () => {
    const result = measure({
      failedAt: 1_000,
      servingAgainAt: 2_000,
      acked: writes(900, 2_100),
      recovered: new Set([1]),
    });
    expect(result.lostWrites).toBe(0);
  });

  it("counts from the first lost write when no earlier write survived", () => {
    const result = measure({
      failedAt: 1_000,
      servingAgainAt: 2_000,
      acked: writes(400),
      recovered: new Set(),
    });
    expect(result.rpoMs).toBe(600);
    expect(result.lostWrites).toBe(1);
  });
});

describe("meets", () => {
  it("checks each objective on its own", () => {
    expect(
      meets({ rtoMs: 60_000, rpoMs: 1_000 }, { rtoMs: 5_000, lostWrites: 40, rpoMs: 8_000 }),
    ).toEqual({ rto: true, rpo: false });
  });
});

describe("worstCaseRpoMs", () => {
  it("is the backup interval, the archive timeout, the lag, or zero", () => {
    expect(worstCaseRpoMs({ kind: "backup", intervalMs: 86_400_000 })).toBe(86_400_000);
    expect(worstCaseRpoMs({ kind: "archive", archiveTimeoutMs: 60_000 })).toBe(60_000);
    expect(worstCaseRpoMs({ kind: "async-replica", lagMs: 80 })).toBe(80);
    expect(worstCaseRpoMs({ kind: "sync-replica" })).toBe(0);
  });
});
