import { describe, expect, it } from "vitest";

import {
  outcomeOf,
  renameCells,
  shapeOf,
  sqlPerDomainFile,
  summaryOf,
  type SceneId,
} from "@/entities/pattern/catalog/repository/simulation";

describe("repository scenes", () => {
  it("changes every domain file when domain code builds SQL", () => {
    expect(summaryOf("inline")).toEqual({ files: 7, domain: 5, added: 10, removed: 10 });
    expect(sqlPerDomainFile("inline")).toEqual([2, 1, 1, 1, 3]);
  });

  it("changes only the SQL repository and the schema behind the interface", () => {
    expect(summaryOf("repo")).toEqual({ files: 2, domain: 0, added: 6, removed: 6 });
    expect(sqlPerDomainFile("repo")).toEqual([0, 0, 0, 0, 0]);
    expect(renameCells("repo").map((cell) => `${cell.part}:${cell.added}`)).toEqual([
      "domain:0",
      "domain:0",
      "domain:0",
      "domain:0",
      "domain:0",
      "repository:5",
    ]);
  });

  it("reads the screen with 51, 2 and 1 statements", () => {
    expect([shapeOf("generic"), shapeOf("batched"), shapeOf("shaped")]).toEqual([
      { statements: 51, rows: 1050 },
      { statements: 2, rows: 1050 },
      { statements: 1, rows: 50 },
    ]);
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["inline", "renameInline", "repository", "fake", "generic", "shaped"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
