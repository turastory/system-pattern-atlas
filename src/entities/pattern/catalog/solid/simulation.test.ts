import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/solid/recordedRuns";
import {
  contractResults,
  depCells,
  DEP_SLOTS,
  framesOf,
  ocpFiles,
  outcomeOf,
  SCENE_IDS,
} from "@/entities/pattern/catalog/solid/simulation";

describe("solid model", () => {
  it("runs the store contract on the page's example with the Go run's result", () => {
    expect(contractResults("map").filter(Boolean)).toHaveLength(RECORDED.lsp.mapPassed);
    expect(contractResults("bounded")).toEqual([true, true, true, false]);
    expect(contractResults("bounded").filter(Boolean)).toHaveLength(RECORDED.lsp.boundedPassed);
  });

  it("lists every file of each OCP package once", () => {
    expect(ocpFiles("switch").map((f) => f.name)).toEqual([
      "export_test.go",
      "export.go",
      "tsv_test.go",
    ]);
    expect(ocpFiles("registry").filter((f) => f.tone === "block")).toEqual([]);
  });

  it("scales the dependency bars to the direct shape", () => {
    expect(depCells(RECORDED.dip.directDeps)).toBe(DEP_SLOTS);
    expect(depCells(RECORDED.dip.invertedDeps)).toBe(7);
  });

  it("breaks only the fat fakes when the storage gains a method", () => {
    const last = framesOf("isp").at(-1);
    expect(last?.rows.map((row) => (row.value?.kind === "build" ? row.value.ok : null))).toEqual([
      false,
      false,
      false,
      true,
      true,
      true,
    ]);
  });

  it("ends every scene as its chapter tells it", () => {
    expect(Object.fromEntries(SCENE_IDS.map((id) => [id, outcomeOf(id)]))).toEqual({
      srp: "fewer-reruns",
      ocp: "no-edit",
      lsp: "contract-caught",
      isp: "no-stubs",
      dip: "fewer-deps",
    });
  });
});
