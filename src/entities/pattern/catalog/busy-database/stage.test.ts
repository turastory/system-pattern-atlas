import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/busy-database/recordedRuns";
import {
  grouped,
  msText,
  rateText,
  servedBy,
  THUMB,
} from "@/entities/pattern/catalog/busy-database/stage";

describe("busy-database stage", () => {
  it("draws the thumbnail from the recorded engine times", () => {
    expect(THUMB.inDatabaseMs).toBe(RECORDED.inDatabase.engineMs);
    expect(THUMB.inApplicationMs).toBe(RECORDED.inApplication.engineMs);
    expect(servedBy(THUMB.windowMs, THUMB.inDatabaseMs)).toBe(10);
    expect(servedBy(THUMB.windowMs, THUMB.inApplicationMs)).toBe(12);
    expect(servedBy(0, THUMB.inDatabaseMs)).toBe(0);
  });

  it("formats numbers for labels", () => {
    expect(grouped(2_617_844)).toBe("2,617,844");
    expect([msText(1309.5275), msText(26.2216), msText(7.8803), msText(0.1578)]).toEqual([
      "1,309.5",
      "26.22",
      "7.88",
      "0.1578",
    ]);
    expect(rateText(6337.1)).toBe("6,337");
  });
});
