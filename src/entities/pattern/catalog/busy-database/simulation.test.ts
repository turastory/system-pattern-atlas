import { describe, expect, it } from "vitest";

import { RECORDED, outsideMs } from "@/entities/pattern/catalog/busy-database/recordedRuns";
import {
  oneConnection,
  recordedOnOneConnection,
  steadyState,
} from "@/entities/pattern/catalog/busy-database/simulation";

describe("busy-database on one connection", () => {
  it("matches the steady state: response time is the work alone until the connection saturates", () => {
    const light = oneConnection({ dbMs: 1, appMs: 9, clients: 5, requests: 5_000 });
    expect(light.throughputPerSec).toBeCloseTo(steadyState(1, 9, 5).throughputPerSec, 0);
    expect(light.meanResponseMs).toBeCloseTo(10, 1);
    const heavy = oneConnection({ dbMs: 1, appMs: 9, clients: 50, requests: 5_000 });
    expect(heavy.throughputPerSec).toBeCloseTo(1_000, -1);
    expect(heavy.meanResponseMs).toBeCloseTo(steadyState(1, 9, 50).responseMs, 0);
    expect(heavy.maxWaiting).toBeGreaterThan(30);
    expect(() => oneConnection({ dbMs: 0, appMs: 1, clients: 1, requests: 1 })).toThrow(RangeError);
  });

  it("caps the recorded ways at one request per engine time", () => {
    const sql = recordedOnOneConnection("inDatabase", 50);
    const app = recordedOnOneConnection("inApplication", 50);
    const all = recordedOnOneConnection("fetchAll", 50);
    expect(sql.throughputPerSec).toBeCloseTo(1_000 / RECORDED.inDatabase.engineMs, -2);
    expect(app.throughputPerSec).toBeCloseTo(1_000 / RECORDED.inApplication.engineMs, -2);
    expect(app.throughputPerSec / sql.throughputPerSec).toBeCloseTo(
      RECORDED.inDatabase.engineMs / RECORDED.inApplication.engineMs,
      1,
    );
    expect(all.meanResponseMs).toBeGreaterThan(1_000);
    expect(outsideMs(RECORDED.inApplication)).toBeGreaterThan(outsideMs(RECORDED.inDatabase));
  });

  it("serves one caller without waiting", () => {
    const one = recordedOnOneConnection("inDatabase", 1);
    expect(one.maxWaiting).toBe(0);
    expect(one.meanResponseMs).toBeCloseTo(
      RECORDED.inDatabase.engineMs + outsideMs(RECORDED.inDatabase),
      6,
    );
  });
});
