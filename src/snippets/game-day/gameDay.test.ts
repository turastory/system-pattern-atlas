import { describe, expect, it } from "vitest";

import {
  abortGuard,
  judge,
  runExperiment,
  type Experiment,
  type Probes,
} from "@/snippets/game-day/gameDay";

const base: Experiment = {
  name: "kill one instance",
  hypothesis: "InstanceDown fires within 60 s and users keep 99% success",
  alert: "InstanceDown",
  detectWithinS: 60,
  minSuccess: 0.99,
  abort: { maxErrorShare: 0.05, checks: 3 },
  maxDurationS: 90,
  runbookAfterS: 10,
};

/** Probes over a scripted run: error share and firing by second since the injection. */
function scripted(errorAt: (s: number) => number, firingFrom: number | null) {
  const calls: string[] = [];
  let now = 0;
  const probes: Probes = {
    inject: async () => void calls.push("inject"),
    revert: async () => void calls.push("revert"),
    runbook: async () => void calls.push(`runbook@${now}`),
    tick: async () => void (now += 1),
    observe: async () => ({
      errorShare: errorAt(now),
      firing: firingFrom !== null && now >= firingFrom,
    }),
  };
  return { probes, calls };
}

describe("game-day runner", () => {
  it("passes when the alert fires in time and runs the runbook step after it", async () => {
    const { probes, calls } = scripted(() => 0, 31);
    const outcome = await runExperiment(base, probes);
    expect(outcome.verdict).toBe("pass");
    expect(outcome.detectS).toBe(31);
    expect(outcome.runbookAtS).toBe(41);
    expect(calls).toEqual(["inject", "runbook@41", "revert"]);
  });

  it("reports a gap when the alert never fires", async () => {
    const burst = {
      ...base,
      alert: "ErrorRatioHigh",
      minSuccess: 0,
      abort: { maxErrorShare: 0.8, checks: 5 },
    };
    const { probes } = scripted((s) => (s <= 60 ? 0.5 : 0), null);
    const outcome = await runExperiment(burst, probes);
    expect(outcome.verdict).toBe("gap");
    expect(outcome.detectS).toBeNull();
    expect(outcome.abortedAtS).toBeNull();
  });

  it("aborts after three bad checks in a row and still reverts the fault", async () => {
    const { probes, calls } = scripted((s) => (s >= 4 ? 0.17 : 0), null);
    const outcome = await runExperiment(base, probes);
    expect(outcome.verdict).toBe("aborted");
    expect(outcome.abortedAtS).toBe(6);
    expect(calls.at(-1)).toBe("revert");
  });

  it("resets the abort streak on a good check", () => {
    const shouldAbort = abortGuard({ maxErrorShare: 0.05, checks: 3 });
    expect([0.1, 0.1, 0, 0.1, 0.1, 0.1].map(shouldAbort)).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
  });

  it("counts a late alert as a gap even when users were fine", () => {
    expect(judge(base, 75, 1, false)).toBe("gap");
    expect(judge(base, 31, 0.98, false)).toBe("gap");
    expect(judge(base, 31, 0.995, false)).toBe("pass");
  });
});
