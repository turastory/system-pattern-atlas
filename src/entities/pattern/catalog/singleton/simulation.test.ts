import { describe, expect, it } from "vitest";

import { seedResults, togetherRun } from "@/entities/pattern/catalog/singleton/simulation";

describe("singleton scenes", () => {
  it("fails the default-reading test after the flag test when the store is a singleton", () => {
    expect(togetherRun("global").map((test) => test.pass)).toEqual([true, true, false]);
    expect(togetherRun("injected").map((test) => test.pass)).toEqual([true, true, true]);
  });

  it("pins the thumbnail rows", () => {
    expect(
      seedResults("global")
        .map((seed) => (seed.pass ? "P" : "F"))
        .join(""),
    ).toBe("PFFFFPFPFPFPFFPFPFPF");
    expect(seedResults("injected").every((seed) => seed.pass)).toBe(true);
  });
});
