import { describe, expect, it } from "vitest";

import {
  changeCells,
  readCells,
  summaryOf,
} from "@/entities/pattern/catalog/anti-corruption-layer/simulation";

describe("anti-corruption-layer scenes", () => {
  it("has every service file read the legacy model without the layer", () => {
    expect(readCells("direct").map((cell) => cell.count)).toEqual([6, 3, 2, 3, 3]);
    expect(readCells("acl").map((cell) => cell.count)).toEqual([8, 0, 0, 0, 0, 0, 0]);
  });

  it("breaks service files when the legacy status field is renamed", () => {
    expect(summaryOf("statusRename", "direct")).toEqual({
      errors: 5,
      files: 4,
      domain: 5,
      layer: 0,
    });
  });

  it("keeps the same change inside the layer", () => {
    expect(summaryOf("statusRename", "acl")).toEqual({ errors: 4, files: 2, domain: 0, layer: 4 });
    expect(summaryOf("amountString", "acl")).toMatchObject({ domain: 0, layer: 3 });
    expect(summaryOf("amountString", "direct")).toMatchObject({ domain: 3, files: 3 });
  });

  it("pins the thumbnail rows", () => {
    expect(changeCells("statusRename", "direct").map((cell) => cell.count)).toEqual([
      0, 2, 1, 1, 1,
    ]);
    expect(changeCells("statusRename", "acl").map((cell) => cell.count)).toEqual([
      2, 2, 0, 0, 0, 0, 0,
    ]);
  });
});
