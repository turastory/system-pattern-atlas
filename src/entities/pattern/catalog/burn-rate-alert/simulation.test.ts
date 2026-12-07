import { describe, expect, it } from "vitest";

import {
  CASE,
  ENV,
  LINE,
  OUTCOME,
  RATIO,
  STEADY_RATIO_24H,
} from "@/entities/pattern/catalog/burn-rate-alert/simulation";
import { alertFor, budgetSpent, detectionHours } from "@/snippets/burn-rate-alert/burnRate";

describe("burn-rate-alert recorded run", () => {
  it("recorded the machine and versions", () => {
    expect(ENV.cores).toBe(14);
    expect(ENV.vmCpus).toBe(4);
    expect(ENV.prometheus).toBe("3.8.0");
    expect(ENV.promtoolTest).toBe("SUCCESS");
  });

  it("let the threshold fire for everything, the steady case 139 times within the SLO", () => {
    expect(OUTCOME.threshold.steady.episodes).toBe(139);
    expect(STEADY_RATIO_24H).toBeLessThan(0.001);
    expect(CASE.steady.budgetSpent).toBeLessThan(budgetSpent(1, 24));
    expect(OUTCOME.threshold.spike.firingS).toBe(750);
    expect(OUTCOME.threshold.sharp.detectS).toBe(15);
  });

  it("fired the 1h window after about 2% of the budget, as burnRate.ts predicts", () => {
    const single = OUTCOME.single.sharp;
    expect(single.detectS).toBe(255);
    expect(single.budgetAtDetect).toBeCloseTo(0.02, 2);
    expect(Math.abs(single.detectS! - detectionHours(0.999, 0.2, 1, 14.4) * 3600)).toBeLessThan(15);
    expect(single.resetS).toBe(3345);
    expect(OUTCOME.single.leak.detectS).toBeNull();
    expect(CASE.leak.budgetSpent).toBeCloseTo(0.0903, 4);
  });

  it("caught the leak on the 6h window after about 5% of the budget", () => {
    const leak = OUTCOME.multiburn.leak;
    expect(leak.detectS).toBe(15885);
    expect(leak.budgetAtDetect).toBeCloseTo(0.05, 2);
    expect(OUTCOME.multiwindow.leak.detectS).toBe(leak.detectS);
    expect(OUTCOME.multiburn.sharp.resetS).toBe(20970);
    expect(leak.resetS).toBe(5865);
  });

  it("stopped sooner with short windows, and never paged the spike or the steady burn", () => {
    expect(OUTCOME.fastpair.sharp.resetS).toBe(270);
    expect(OUTCOME.multiwindow.sharp.resetS).toBe(1740);
    expect(OUTCOME.multiwindow.leak.resetS).toBe(540);
    for (const strategy of ["single", "multiburn", "fastpair", "multiwindow"] as const) {
      expect(OUTCOME[strategy].spike.episodes, strategy).toBe(0);
      expect(OUTCOME[strategy].steady.episodes, strategy).toBe(0);
    }
  });

  it("agrees with burnRate.ts right after the outage: 1h still high, 5m clean", () => {
    const at = (w: "5m" | "1h" | "6h", s: number) => RATIO.sharp[w].find((p) => p.s === s)!.v;
    const s = 1800 + 600;
    expect(at("1h", s)).toBeGreaterThan(LINE.fast);
    expect(at("5m", s)).toBeLessThan(LINE.fast);
    expect(
      alertFor(
        { "5m": at("5m", s), "30m": 0, "1h": at("1h", s), "6h": at("6h", s), "3d": 0 },
        0.999,
      ),
    ).toBeNull();
  });
});
