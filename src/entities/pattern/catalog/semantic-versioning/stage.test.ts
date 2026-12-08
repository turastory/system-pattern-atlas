import { describe, expect, it } from "vitest";

import { chipBox, shownCount } from "@/entities/pattern/catalog/semantic-versioning/stage";

describe("semantic-versioning stage", () => {
  it("shows the first chip at once and every chip by PUBLISHED_AT", () => {
    expect(shownCount(4, 0)).toBe(1);
    expect(shownCount(4, 0.45)).toBe(4);
    expect(shownCount(4, 1)).toBe(4);
  });

  it("lays chips edge to edge with the gap", () => {
    expect(chipBox(0, 4, 0, 102, 2)).toEqual({ x: 0, w: 24 });
    expect(chipBox(3, 4, 0, 102, 2)).toEqual({ x: 78, w: 24 });
  });
});
