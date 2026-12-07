import { describe, expect, it } from "vitest";

import {
  PRESTOP,
  stoppedMs,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/graceful-shutdown/simulation";
import { count, seconds, THUMB, timeX } from "@/entities/pattern/catalog/graceful-shutdown/stage";

describe("graceful-shutdown stage", () => {
  it("keeps the thumbnail's numbers equal to the recorded run", () => {
    expect(THUMB.inFlight).toEqual(PRESTOP.inFlight.slice(0, THUMB.inFlight.length));
    expect(THUMB.deleteMs).toBe(PRESTOP.deleteMs);
    expect(THUMB.sigtermMs).toBe(PRESTOP.sigtermMs);
    expect(THUMB.stoppedMs).toBe(stoppedMs("gs/prestop"));
    expect(PRESTOP.errors).toBe(0);
    // The Pod stops inside the thumbnail's 9 s window.
    expect(THUMB.deleteMs + THUMB.stoppedMs).toBeLessThan(THUMB.inFlight.length * THUMB.bucketMs);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_400);
  });

  it("formats labels and places times", () => {
    expect(count(2101)).toBe("2,101");
    expect(seconds(5083.8)).toBe("5.1");
    expect(timeX(10_000, 5_000, 0, 100)).toBe(50);
    expect(timeX(10_000, 20_000, 0, 100)).toBe(100);
  });
});
