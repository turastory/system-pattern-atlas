import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/event-sourcing/event-store.sql?raw";

describe("event-sourcing event-store.sql", () => {
  const code = sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join(" ")
    .replace(/\s+/g, " ");

  it("keeps one row per stream version and refuses updates and deletes", () => {
    expect(code).toContain("UNIQUE (stream_id, version)");
    expect(code).toContain("BEFORE UPDATE OR DELETE ON events");
  });

  it("checks the expected version before it appends", () => {
    expect(code).toContain("IF v_current <> p_expected THEN");
    expect(code).toContain("SELECT p_stream, p_expected + i, p_types[i], p_schema, p_data[i]");
  });

  it("is the file the recorded run loaded", () => {
    // Vitest runs from site/; the recorded runs are copied next to it under evidence/.
    const meta = Object.fromEntries(
      readFileSync(resolve(process.cwd(), "evidence/verify/event-sourcing/results.tsv"), "utf8")
        .split("\n")
        .map((line) => line.split("\t"))
        .filter((cells) => cells.length === 2),
    );
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/event-sourcing/event-store.sql"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(meta.snippet_sha256);
  });
});
