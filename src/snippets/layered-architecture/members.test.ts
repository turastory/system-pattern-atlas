import { describe, expect, it } from "vitest";

import { buildMembers, gradeOf, mayImport } from "@/snippets/layered-architecture/members";

describe("layered-architecture members.ts", () => {
  it("lets a layer import only downward, and closed layers only one step", () => {
    expect(mayImport("presentation", "business", "closed")).toBe(true);
    expect(mayImport("business", "data", "closed")).toBe(true);
    expect(mayImport("presentation", "data", "closed")).toBe(false);
    expect(mayImport("presentation", "data", "open")).toBe(true);
    for (const layering of ["closed", "open"] as const) {
      expect(mayImport("data", "presentation", layering)).toBe(false);
      expect(mayImport("data", "business", layering)).toBe(false);
      expect(mayImport("business", "presentation", layering)).toBe(false);
      expect(mayImport("data", "data", layering)).toBe(true);
    }
  });

  it("grades in one place", () => {
    expect(gradeOf(1500)).toBe("gold");
    expect(gradeOf(1500, 2000)).toBe("silver");
    expect(gradeOf(299)).toBe("bronze");
  });

  it("serves a request through the three layers", () => {
    const api = buildMembers();
    expect(api.handle("POST", "/members", { name: " kim ", email: "kim@example.com" })).toEqual({
      status: 201,
      body: { id: 1 },
    });
    expect(api.handle("POST", "/members", { name: "", email: "x" }).status).toBe(400);
    expect(api.handle("PATCH", "/members/1/points", { points: 1500 }).status).toBe(204);
    expect(api.handle("PATCH", "/members/1/points", { points: -1 }).status).toBe(400);
    expect(api.handle("GET", "/members/1")).toEqual({
      status: 200,
      body: { id: 1, name: "kim", email: "kim@example.com", points: 1500, grade: "gold" },
    });
    expect(api.handle("GET", "/members/2").status).toBe(404);
  });
});
