import { describe, expect, it } from "vitest";

import {
  requests,
  RUN,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/connection-pooling/simulation";
import {
  durationLabel,
  requestParts,
  THUMB_REQUESTS,
  timeX,
} from "@/entities/pattern/catalog/connection-pooling/stage";

describe("connection-pooling stage", () => {
  it("keeps the thumbnail's requests equal to the recorded runs", () => {
    for (const id of ["connect", "pool"] as const) {
      const recorded = requests(RUN[id]);
      THUMB_REQUESTS[id].forEach(([start, ms, connectMs], index) => {
        expect(recorded[index], `${id} ${index}`).toEqual({ start, ms, connectMs });
      });
    }
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_600);
  });

  it("splits a request into opening the connection and the query", () => {
    expect(requestParts(10, 5, 3, 9)).toEqual({ connect: 0, query: 0 });
    expect(requestParts(10, 5, 3, 12)).toEqual({ connect: 2, query: 0 });
    expect(requestParts(10, 5, 3, 20)).toEqual({ connect: 3, query: 2 });
    expect(timeX(40, 20, 8, 344)).toBe(176);
    expect(durationLabel(2.88)).toEqual({ value: "2.9", unit: "ms" });
    expect(durationLabel(968.6)).toEqual({ value: "969", unit: "ms" });
    expect(durationLabel(4381.4)).toEqual({ value: "4.4", unit: "s" });
  });
});
