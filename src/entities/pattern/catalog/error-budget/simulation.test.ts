import { describe, expect, it } from "vitest";

import {
  BUDGET,
  DECISIONS,
  DERIVED,
  ENV,
  EXHAUSTED,
  LEDGER,
  SO_FAR,
  SPENT,
  TABLE,
} from "@/entities/pattern/catalog/error-budget/simulation";
import { consumed } from "@/snippets/error-budget/errorBudget";

describe("error-budget recorded run", () => {
  it("recorded the machine and versions", () => {
    expect(ENV.cores).toBe(14);
    expect(ENV.vmCpus).toBe(4);
    expect(ENV.prometheus).toBe("3.8.0");
    expect(ENV.clientGolang).toBe("v1.25.0");
    expect(ENV.promtoolTest).toBe("SUCCESS");
  });

  it("agrees with the run's own derived rows", () => {
    expect(LEDGER.requests).toMatchObject({ eligible: 28_001, bad: 321 });
    expect(LEDGER.requests.eligible).toBe(DERIVED.requests.total);
    expect(BUDGET.requests).toBe(DERIVED.requests.budget);
    expect(LEDGER.windows).toMatchObject({ eligible: 300, bad: DERIVED.windows.bad });
    expect(BUDGET.windows).toBe(3);
    for (const incident of ["quiet", "peak", "partial"] as const) {
      expect(SPENT[incident].bad, incident).toBe(DERIVED[incident].bad);
      expect(SPENT[incident].badWindows, incident).toBe(DERIVED[incident].bad_windows);
    }
    expect(EXHAUSTED).toEqual({ requests: 169, windows: 161 });
  });

  it("charged the busy outage five times the quiet one in requests, the same in windows", () => {
    expect([SPENT.quiet.bad, SPENT.peak.bad, SPENT.partial.bad]).toEqual([40, 201, 80]);
    expect(SPENT.quiet.badWindows).toBe(SPENT.peak.badWindows);
    expect(SPENT.partial.badWindows).toBe(20);
    expect(consumed(LEDGER.requests)).toBeCloseTo(1.146, 3);
    expect(SO_FAR.at(-1)!.bad).toBe(321);
  });

  it("applies the policy: features held once spent, the P0 fix shipped, postmortems over 20%", () => {
    expect(DECISIONS.map((d) => [d.s, d.change, d.isAllowed])).toEqual([
      [20, "feature", true],
      [70, "feature", true],
      [120, "feature", true],
      [150, "feature", true],
      [190, "feature", false],
      [225, "feature", false],
      [255, "p0-fix", true],
      [288, "feature", false],
    ]);
    expect([SPENT.quiet, SPENT.peak, SPENT.partial].map((s) => s.isPostmortem)).toEqual([
      false,
      true,
      true,
    ]);
  });

  it("gives the 30-day budgets", () => {
    expect(TABLE.map((row) => row.minutes)).toEqual([432, 43.2, 4.32]);
  });
});
