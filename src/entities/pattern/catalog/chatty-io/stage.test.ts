import { describe, expect, it } from "vitest";

import { ONE_BY_ONE, run, THUMBNAIL } from "@/entities/pattern/catalog/chatty-io/simulation";
import { callShare, shortMs, THUMB } from "@/entities/pattern/catalog/chatty-io/stage";

describe("chatty-io stage", () => {
  it("draws the thumbnail from the model's runs", () => {
    const small = run(THUMBNAIL.items, ONE_BY_ONE);
    const batch = run(THUMBNAIL.items, { kind: "batched", maxBatch: THUMBNAIL.items });
    expect(THUMB.items).toBe(THUMBNAIL.items);
    expect(
      THUMB.oneByOne.map(([s, e]) => [Math.round(s * 10) / 10, Math.round(e * 10) / 10]),
    ).toEqual(small.calls.map((call) => [call.startMs, call.endMs]));
    expect(THUMB.together).toEqual([batch.calls[0]!.startMs, batch.calls[0]!.endMs]);
    expect(THUMB.axisMs).toBe(small.elapsedMs);
  });

  it("measures how far a call has gone", () => {
    expect([callShare(2, 4, 1), callShare(2, 4, 3), callShare(2, 4, 5)]).toEqual([0, 0.5, 1]);
  });

  it("shortens times for labels", () => {
    expect([shortMs(140.475), shortMs(15.556), shortMs(0.126)]).toEqual([
      "140.5",
      "15.556",
      "0.126",
    ]);
  });
});
