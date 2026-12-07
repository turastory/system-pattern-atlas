import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/cqrs/read-model.sql?raw";

describe("cqrs read-model.sql", () => {
  const code = sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join(" ")
    .replace(/\s+/g, " ");

  it("locks the checkpoint and reads the events after it in position order", () => {
    expect(code).toContain("WHERE name = 'orders' FOR UPDATE");
    expect(code).toContain("WHERE position > v_from ORDER BY position LIMIT p_batch");
    expect(code).toContain("UPDATE projection_checkpoint SET position = v_to");
  });

  it("indexes the read table by the query it serves", () => {
    expect(code).toContain("ON order_summary (customer_id, placed_at DESC)");
    expect(code).toContain("ON CONFLICT (order_id) DO NOTHING");
  });

  it("is the file the recorded run loaded", () => {
    // Vitest runs from site/; the recorded runs are copied next to it under evidence/.
    const meta = Object.fromEntries(
      readFileSync(resolve(process.cwd(), "evidence/verify/cqrs/results.tsv"), "utf8")
        .split("\n")
        .map((line) => line.split("\t"))
        .filter((cells) => cells.length === 2),
    );
    const file = readFileSync(resolve(process.cwd(), "src/snippets/cqrs/read-model.sql"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(meta.snippet_sha256);
  });
});
