import { describe, expect, it } from "vitest";

import {
  availability,
  calendarToDate,
  type Counts,
  latency,
  meets,
  ratio,
  rolling,
} from "@/snippets/sli-slo/sli";

describe("sli-slo sli.ts", () => {
  it("counts 5xx as the only bad availability events", () => {
    const counts = availability({ "200": 9_880, "404": 100, "500": 15, "502": 5 });
    expect(counts).toEqual({ good: 9_980, valid: 10_000 });
    expect(ratio(counts)).toBe(0.998);
    expect(meets(counts, 0.99)).toBe(true);
    expect(meets(counts, 0.999)).toBe(false);
    expect(ratio({ good: 0, valid: 0 })).toBe(1);
  });

  it("reads the latency SLI from the bucket at the threshold", () => {
    const buckets = [
      { le: 0.05, count: 900 },
      { le: 0.1, count: 990 },
      { le: Infinity, count: 1_000 },
    ];
    expect(latency(buckets, 0.1)).toEqual({ good: 990, valid: 1_000 });
    expect(() => latency(buckets, 0.3)).toThrow("no bucket at le=0.3");
  });

  it("keeps an incident in a rolling window after a calendar period has reset", () => {
    // 100,000 requests a day, 20 of them bad; 2,000 more bad on day 26 and 600 more on day 40.
    const days: Counts[] = Array.from({ length: 60 }, (_, day) => {
      const bad = 20 + (day === 26 ? 2_000 : 0) + (day === 40 ? 600 : 0);
      return { good: 100_000 - bad, valid: 100_000 };
    });
    expect(ratio(calendarToDate(days, 29, 30))).toBeCloseTo(1 - 2_600 / 3_000_000, 12);
    expect(meets(calendarToDate(days, 40, 30), 0.999)).toBe(true);
    expect(meets(rolling(days, 40, 28), 0.999)).toBe(false);
    expect(meets(rolling(days, 54, 28), 0.999)).toBe(true);
    expect(rolling(days, 3, 28).valid).toBe(400_000);
  });
});
