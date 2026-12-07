import { describe, expect, it } from "vitest";

import {
  alertFor,
  budgetSpent,
  burnRate,
  burnRateFor,
  detectionHours,
  hoursToExhaustion,
  RULES,
  type Ratios,
} from "@/snippets/burn-rate-alert/burnRate";

const SLO = 0.999;
const quiet: Ratios = { "5m": 0.0002, "30m": 0.0002, "1h": 0.0002, "6h": 0.0002, "3d": 0.0002 };

describe("burn rate", () => {
  it("spends the Workbook's budget shares", () => {
    expect(burnRate(0.001, SLO)).toBeCloseTo(1);
    expect(burnRateFor(0.02, 1)).toBeCloseTo(14.4);
    expect(burnRateFor(0.05, 6)).toBeCloseTo(6);
    expect(burnRateFor(0.1, 72)).toBeCloseTo(1);
    expect(burnRateFor(0.05, 1)).toBeCloseTo(36);
    expect(budgetSpent(14.4, 1)).toBeCloseTo(0.02);
  });

  it("empties a 99.9% budget in 43 minutes at 100% errors", () => {
    expect(hoursToExhaustion(burnRate(1, SLO)) * 60).toBeCloseTo(43.2);
    expect(hoursToExhaustion(1) / 24).toBe(30);
  });

  it("detects a 20% outage on the 1h window after 4.32 minutes", () => {
    expect(detectionHours(SLO, 0.2, 1, 14.4) * 60).toBeCloseTo(4.32);
    // A burn rate of 8 never reaches the 14.4 pair.
    expect(detectionHours(SLO, 0.008, 1, 14.4)).toBe(Infinity);
    expect(detectionHours(SLO, 0.008, 6, 6)).toBeCloseTo(4.5);
  });

  it("pages only when both windows of a pair agree", () => {
    expect(alertFor(quiet, SLO)).toBeNull();
    // Right after a sharp outage stopped: the 1h window is still high, the 5m window is clean.
    expect(alertFor({ ...quiet, "1h": 0.1, "5m": 0 }, SLO)).toBeNull();
    expect(alertFor({ ...quiet, "1h": 0.1, "5m": 0.2 }, SLO)).toBe("page");
    expect(alertFor({ ...quiet, "6h": 0.008, "30m": 0.008 }, SLO)).toBe("page");
    expect(alertFor({ ...quiet, "3d": 0.0015, "6h": 0.0015 }, SLO)).toBe("ticket");
    expect(RULES.map((rule) => rule.burnRate)).toEqual([14.4, 6, 1]);
  });
});
