import { describe, expect, it } from "vitest";

import {
  backfillBatches,
  blockers,
  canRun,
  SCHEMAS,
  sqlFor,
} from "@/snippets/expand-contract/expandContract";

describe("expand-contract expandContract", () => {
  it("writes each version's statements", () => {
    expect(sqlFor("v1", "read", 7, "a").text).toBe("SELECT name FROM users WHERE id = $1");
    expect(sqlFor("v2", "update", 7, "a")).toEqual({
      text: "UPDATE users SET name = $2, full_name = $2 WHERE id = $1",
      values: [7, "a"],
    });
    expect(sqlFor("v3", "read", 7, "a").text).toBe("SELECT full_name FROM users WHERE id = $1");
    expect(sqlFor("v4", "insert", 0, "a")).toEqual({
      text: "INSERT INTO users (full_name, email) VALUES ($1, $2)",
      values: ["a", "a@example.com"],
    });
  });

  it("breaks v1 on a one-step rename and nothing on the expanded schema", () => {
    expect(blockers(SCHEMAS.renamed, ["v1", "v4"])).toEqual(["v1 uses missing column name"]);
    expect(blockers(SCHEMAS.expanded, ["v1", "v2", "v3", "v4"])).toEqual([]);
  });

  it("keeps name required until v4 stops writing it", () => {
    expect(canRun(SCHEMAS.before, "v4")).toBe("v4 uses missing column full_name");
    expect(canRun({ columns: ["name", "full_name"], notNull: ["name"] }, "v4")).toBe(
      "v4 inserts without name",
    );
  });

  it("contracts only after the last version that uses name is gone", () => {
    expect(blockers(SCHEMAS.contracted, ["v3", "v4"])).toEqual(["v3 uses missing column name"]);
    expect(blockers(SCHEMAS.contracted, ["v4"])).toEqual([]);
  });

  it("covers the id range in batches", () => {
    expect(backfillBatches(1, 25, 10)).toEqual([
      [1, 10],
      [11, 20],
      [21, 25],
    ]);
    expect(backfillBatches(1, 100_000, 10_000)).toHaveLength(10);
    expect(() => backfillBatches(1, 10, 0)).toThrow(RangeError);
  });
});
