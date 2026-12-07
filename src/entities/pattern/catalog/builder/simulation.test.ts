import { describe, expect, it } from "vitest";

import {
  breaksOnAdd,
  extraNs,
  siteCells,
  valuesWritten,
  zeroRetryOutcome,
} from "@/entities/pattern/catalog/builder/simulation";

describe("builder scenes", () => {
  it("writes every setting at positional call sites and only the wanted ones elsewhere", () => {
    expect(valuesWritten("positional")).toBe(72);
    expect(valuesWritten("config")).toBe(27);
    expect(siteCells("positional")[0]?.slots).toEqual([
      "wanted",
      "wanted",
      "default",
      "default",
      "default",
      "default",
    ]);
    expect(siteCells("builder")[2]?.slots).toEqual(["wanted"]);
  });

  it("pins the thumbnail rows: positional sites break, builder sites don't", () => {
    expect(breaksOnAdd("positional")).toBe(true);
    expect(breaksOnAdd("builder")).toBe(false);
  });

  it("reads what the sites asking for 0 retries got", () => {
    expect(zeroRetryOutcome("config", "payments")).toBe(3);
    expect(zeroRetryOutcome("builder", "audit")).toBe(0);
    expect(zeroRetryOutcome("config", "tax")).toBeUndefined();
  });

  it("reads the construction cost against the positional constructor", () => {
    expect(extraNs("funcopts")).toBe(7.92);
    expect(extraNs("builder")).toBe(5.49);
  });
});
