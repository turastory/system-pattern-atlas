import { describe, expect, it } from "vitest";

import {
  factoryCell,
  serviceCells,
  summaryOf,
} from "@/entities/pattern/catalog/factory-method/simulation";

describe("factory-method scenes", () => {
  it("changes every service file when each one builds the product", () => {
    expect(summaryOf("direct", "field")).toEqual({
      codeFiles: 7,
      services: 5,
      added: 28,
      removed: 14,
    });
    expect(summaryOf("direct", "product")).toEqual({
      codeFiles: 7,
      services: 5,
      added: 95,
      removed: 0,
    });
  });

  it("changes no service file behind the factory method", () => {
    expect(summaryOf("factory", "field")).toEqual({
      codeFiles: 3,
      services: 0,
      added: 25,
      removed: 11,
    });
    expect(summaryOf("factory", "product")).toEqual({
      codeFiles: 3,
      services: 0,
      added: 53,
      removed: 0,
    });
  });

  it("pins the thumbnail rows", () => {
    expect(serviceCells("direct", "field").map((cell) => cell.added)).toEqual([1, 1, 1, 1, 1]);
    expect(serviceCells("factory", "field").map((cell) => cell.added)).toEqual([0, 0, 0, 0, 0]);
    expect(factoryCell("field")).toEqual({ file: "mail/mail.go", added: 1, removed: 1 });
  });
});
