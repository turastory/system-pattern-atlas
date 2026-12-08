import { describe, expect, it } from "vitest";

import { rowLayout, shownCount, teamFill } from "@/entities/pattern/catalog/code-review/stage";
import { ROLE_FILL } from "@/shared/sim/palette";

describe("code-review stage", () => {
  it("shows one piece at once and all by ALL_SHOWN_AT", () => {
    expect(shownCount(5, 0)).toBe(1);
    expect(shownCount(5, 0.7)).toBe(5);
  });

  it("gives every team its own fill", () => {
    const teams = ["@shop/api", "@shop/payments", "@shop/dba", "@shop/web", "@shop/docs"];
    expect(new Set(teams.map(teamFill)).size).toBe(5);
    expect(teamFill("@someone")).toBe(ROLE_FILL.worker);
  });
});

describe("rowLayout", () => {
  it("places boxes edge to edge with the gap", () => {
    expect(rowLayout([10, 20, 5], 2, 4)).toEqual([2, 16, 40]);
  });
});
