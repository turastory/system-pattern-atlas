import { describe, expect, it } from "vitest";

import {
  crashPointsFor,
  DEFAULT_PARAMS,
  MODES,
  runScenario,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/idempotent-consumer/simulation";
import {
  activeSteps,
  deliveriesOf,
  DELIVERY_SLOTS,
  restartLeft,
  stepsFor,
} from "@/entities/pattern/catalog/idempotent-consumer/stage";

const allParams = () =>
  MODES.flatMap((mode) =>
    crashPointsFor(mode).flatMap((crashAfter) =>
      [1, 2, 3].flatMap((crashOnMessage) =>
        [1000, 2000, 10_000].map((retentionMs) => ({
          ...DEFAULT_PARAMS,
          mode,
          crashAfter,
          crashOnMessage,
          retentionMs,
        })),
      ),
    ),
  );

describe("idempotent consumer stage helpers", () => {
  it("fits every control combination in the delivery strip", () => {
    const longest = Math.max(
      ...allParams().map((params) => deliveriesOf(runScenario(params)).length),
    );
    expect(longest).toBeLessThanOrEqual(DELIVERY_SLOTS);
  });

  it("numbers the steps of each mode", () => {
    expect(stepsFor("dedup-table")).toEqual(["receive", "apply", "ack"]);
    expect(stepsFor("dedup-after-commit")).toEqual(["receive", "apply", "record", "ack"]);
  });

  it("reads the thumbnail runs: m-2 applied again without a record, skipped with one", () => {
    const [plain, dedup] = THUMBNAIL_SCENARIO.runs.map((params) =>
      deliveriesOf(runScenario(params)).map((delivery) => `${delivery.id} ${delivery.result}`),
    );
    expect(plain).toEqual(["m-1 applied", "m-2 applied", "m-2 applied-again", "m-3 applied"]);
    expect(dedup).toEqual(["m-1 applied", "m-2 applied", "m-2 skipped", "m-3 applied"]);
  });

  it("tints the redelivered copy amber and its second effect red", () => {
    const plain = runScenario({ ...DEFAULT_PARAMS, mode: "none" });
    // m-2 is received again at 3600 and applied again at 4000.
    expect(activeSteps(plain, 3500).map((item) => [item.step, item.tone])).toEqual([
      ["receive", "block"],
    ]);
    expect(activeSteps(plain, 3900).map((item) => [item.step, item.tone])).toEqual([
      ["apply", "fail"],
    ]);
    const dedup = runScenario(DEFAULT_PARAMS);
    expect(activeSteps(dedup, 3900)).toEqual([
      expect.objectContaining({ step: "apply", tone: "block", skipped: true }),
    ]);
  });

  it("counts down the redelivery wait while the consumer is down", () => {
    const trace = runScenario(DEFAULT_PARAMS);
    expect(restartLeft(trace, 1999)).toBeNull();
    expect(restartLeft(trace, 2000)).toBe(1);
    expect(restartLeft(trace, 2600)).toBeCloseTo(0.5);
    expect(restartLeft(trace, 3200)).toBeNull();
  });
});
