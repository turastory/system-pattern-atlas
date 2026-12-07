import { describe, expect, it } from "vitest";

import {
  fieldUse,
  fileCells,
  summaryOf,
} from "@/entities/pattern/catalog/bounded-context/simulation";

describe("bounded-context scenes", () => {
  it("counts the shared model's fields by the teams that read them", () => {
    const use = fieldUse();
    expect(use).toHaveLength(11);
    expect(use.filter((item) => item.billing)).toHaveLength(7);
    expect(use.filter((item) => item.shipping)).toHaveLength(5);
    expect(use.filter((item) => item.billing && item.shipping).map((item) => item.field)).toEqual([
      "name",
      "address",
    ]);
    expect(use.filter((item) => !item.billing && !item.shipping).map((item) => item.field)).toEqual(
      ["id"],
    );
  });

  it("breaks billing too when shipping changes the shared model", () => {
    expect(summaryOf("addresses", "shared")).toEqual({
      errors: 12,
      files: 5,
      billing: 5,
      shipping: 7,
      boundary: 0,
    });
  });

  it("keeps billing untouched when shipping changes its own model", () => {
    expect(summaryOf("addresses", "contexts")).toEqual({
      errors: 8,
      files: 4,
      billing: 0,
      shipping: 7,
      boundary: 1,
    });
  });

  it("confines an upstream rename to the two translators", () => {
    expect(summaryOf("rename", "contexts")).toMatchObject({ errors: 2, boundary: 2 });
    expect(summaryOf("rename", "shared")).toMatchObject({ errors: 3, files: 3 });
  });

  it("pins the thumbnail rows: six cells on top, eight with translators below", () => {
    const top = fileCells("addresses", "shared");
    const bottom = fileCells("addresses", "contexts");
    expect(top.map((cell) => cell.errors)).toEqual([4, 0, 1, 4, 2, 1]);
    expect(bottom.map((cell) => cell.errors)).toEqual([0, 0, 0, 4, 2, 1, 0, 1]);
  });
});
