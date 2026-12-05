import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import cql from "@/snippets/quorum/quorum.cql?raw";

describe("quorum quorum.cql", () => {
  const code = cql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join(" ")
    .replace(/\s+/g, " ");

  it("keeps three replicas and reads and writes at QUORUM", () => {
    expect(code).toContain("'replication_factor': 3");
    expect(code).toContain("CONSISTENCY QUORUM;");
    expect(code.indexOf("CONSISTENCY QUORUM;")).toBeLessThan(code.indexOf("INSERT"));
  });

  it("is the file the recorded run executed, and its read saw the write", () => {
    // Vitest runs from site/; the recorded runs are copied next to it under evidence/.
    const rows = readFileSync(resolve(process.cwd(), "evidence/verify/quorum/results.tsv"), "utf8")
      .split("\n")
      .map((line) => line.split("\t"));
    const sha = rows.find((cells) => cells[6] === "snippet_sha256")?.[7];
    const file = readFileSync(resolve(process.cwd(), "src/snippets/quorum/quorum.cql"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(sha);
    expect(rows.find((cells) => cells[6] === "cqlsh -f quorum.cql")?.[7]).toBe("written at QUORUM");
  });
});
