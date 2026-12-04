import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  refundOf,
  runScenario,
  stateAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/compensating-transaction/simulation";

/** What hotel-compensation.sql did on postgres:17.12 (research/verify/compensating-transaction). */
const recorded = (scenario: string, item: string) =>
  readFileSync(
    resolve(process.cwd(), "evidence/verify/compensating-transaction/results.tsv"),
    "utf8",
  )
    .split("\n")
    .map((line) => line.split("\t"))
    .find(([s, i]) => s === scenario && i === item)?.[2];

describe("compensating transaction model", () => {
  it("cancels newest first and refunds minus the fee, as the SQL example did", () => {
    const trace = runScenario(DEFAULT_PARAMS);
    expect(trace.compensated).toEqual(["hotel", "flight"]);
    expect(trace.final.hotel).toEqual({ status: "CANCELLED", refunds: [refundOf(100)] });
    expect(String(refundOf(100))).toBe(recorded("cancel-once", "refunds"));
    expect(trace.final.car.status).toBe("none");
    expect(trace.ending).toBe("compensated");
  });

  it("logs every step before sending it, and its answer when it comes", () => {
    const log = runScenario(DEFAULT_PARAMS).final.log.map((e) => `${e.step}:${e.status}`);
    expect(log).toEqual([
      "flight:started",
      "flight:done",
      "hotel:started",
      "hotel:done",
      "car:started",
      "car:failed",
      "hotel:compensated",
      "flight:compensated",
    ]);
  });

  it("retries the hotel cancellation and refunds once with the key, twice without", () => {
    const params = { ...DEFAULT_PARAMS, hotelCancelErrors: 1, isHotelReplyLost: true };
    expect(runScenario(params).final.hotel.refunds).toEqual([90]);
    const without = runScenario({ ...params, isIdempotent: false });
    expect(without.final.hotel.refunds).toEqual([90, 90]);
    expect(without.ending).toBe("double-refund");
  });

  it("resumes from a durable log after a crash, and leaves the flight booked without one", () => {
    expect(runScenario({ ...DEFAULT_PARAMS, crashAfter: 1 }).ending).toBe("compensated");
    const lost = runScenario({ ...DEFAULT_PARAMS, crashAfter: 1, isLogDurable: false });
    expect(lost.final.flight.status).toBe("BOOKED");
    expect(lost.ending).toBe("orphan");
  });

  it("cancels a car whose reply was lost only when started steps count", () => {
    const unknown = { ...DEFAULT_PARAMS, car: "timeout-booked" } as const;
    expect(runScenario(unknown).final.car).toEqual({ status: "CANCELLED", refunds: [45] });
    expect(runScenario({ ...unknown, includeStarted: false }).ending).toBe("orphan");
    const never = runScenario({ ...DEFAULT_PARAMS, car: "timeout-unbooked" });
    expect(never.final.car).toEqual({ status: "CANCELLED", refunds: [] });
  });

  it("sends a cancellation notice for an early mail and no mail at all when it comes last", () => {
    const early = runScenario({ ...DEFAULT_PARAMS, mail: "early" });
    expect(early.final.mail).toEqual({ confirmations: 1, notices: 1 });
    expect(early.ending).toBe("apologized");
    expect(runScenario({ ...DEFAULT_PARAMS, mail: "last" }).final.mail).toEqual({
      confirmations: 0,
      notices: 0,
    });
  });

  it("is deterministic and shows the start state before the first event", () => {
    expect(runScenario(DEFAULT_PARAMS).final).toEqual(runScenario(DEFAULT_PARAMS).final);
    expect(stateAt(runScenario(DEFAULT_PARAMS), -1).log).toEqual([]);
  });

  it("ends the thumbnail run before its still frame", () => {
    expect(runScenario(THUMBNAIL_SCENARIO.params).endsAt).toBeLessThanOrEqual(
      THUMBNAIL_SCENARIO.stillAtMs,
    );
  });
});
