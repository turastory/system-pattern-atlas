import { describe, expect, it } from "vitest";

import {
  clientRows,
  outcomeOf,
  summaryOf,
  type SceneId,
} from "@/entities/pattern/catalog/law-of-demeter/simulation";

describe("law-of-demeter scenes", () => {
  it("breaks every client that walks the chain", () => {
    expect(clientRows("ask").map((row) => `${row.client}:${row.chains}:${row.broken}`)).toEqual([
      "label:4:true",
      "invoice:4:true",
      "tax:2:true",
      "delivery:2:true",
      "fraud:1:true",
    ]);
    expect(summaryOf("ask")).toEqual({
      clientCodeFiles: 5,
      testFiles: 2,
      orderFiles: 2,
      files: 9,
      added: 24,
      removed: 19,
      errors: 9,
    });
  });

  it("keeps every client that talks to the order only", () => {
    expect(clientRows("tell").every((row) => !row.broken && row.chains === 0)).toBe(true);
    expect(summaryOf("tell")).toEqual({
      clientCodeFiles: 0,
      testFiles: 2,
      orderFiles: 2,
      files: 4,
      added: 19,
      removed: 17,
      errors: 0,
    });
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["ask", "split", "tell", "wide", "lint"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
