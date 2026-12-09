import { describe, expect, it } from "vitest";

import {
  BATCH_SIZES,
  LOOP_SIZES,
  MAX_IN_FLIGHT,
  ONE_BY_ONE,
  PAGE,
  PROPERTIES,
  run,
  THUMBNAIL,
} from "@/entities/pattern/catalog/chatty-io/simulation";

describe("chatty-io model runs (2 ms round trip, 0.1 ms per item)", () => {
  it("pins the numbers the story quotes", () => {
    expect(run(PROPERTIES, ONE_BY_ONE)).toMatchObject({ requests: 3, elapsedMs: 6.3 });
    expect(run(PROPERTIES, { kind: "batched", maxBatch: PROPERTIES })).toMatchObject({
      requests: 1,
      elapsedMs: 2.3,
    });
    expect(LOOP_SIZES.map((n) => run(n, ONE_BY_ONE).elapsedMs)).toEqual([21, 210, 2100]);
    expect(run(PAGE, { kind: "concurrent", maxInFlight: MAX_IN_FLIGHT })).toMatchObject({
      requests: 100,
      elapsedMs: 21,
      peakInFlight: 10,
    });
    expect(
      BATCH_SIZES.map((maxBatch) => {
        const { requests, elapsedMs } = run(PAGE, { kind: "batched", maxBatch });
        return [requests, elapsedMs];
      }),
    ).toEqual([
      [4, 18],
      [1, 12],
    ]);
  });

  it("finishes the thumbnail's single batch long before the eighth small call", () => {
    const small = run(THUMBNAIL.items, ONE_BY_ONE);
    const batch = run(THUMBNAIL.items, { kind: "batched", maxBatch: THUMBNAIL.items });
    expect([small.elapsedMs, batch.elapsedMs]).toEqual([16.8, 2.8]);
  });
});
