import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/split-brain/fenced-write.sql?raw";

describe("split-brain fenced-write.sql", () => {
  it("updates only when the stored fence is not greater than the token", () => {
    const statement = sql
      .split("\n")
      .filter((line) => !line.startsWith("--"))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    expect(statement).toBe(
      "UPDATE documents SET body = :'body', fence = :token WHERE id = :id AND fence <= :token;",
    );
  });

  it("is the file the recorded fencing run executed", () => {
    // Vitest runs from site/; the recorded runs are copied next to it under evidence/.
    const rows = readFileSync(
      resolve(process.cwd(), "evidence/verify/split-brain/results.tsv"),
      "utf8",
    )
      .split("\n")
      .map((line) => line.split("\t"));
    const recorded = rows.find((cells) => cells[7] === "snippet_sha256")?.[8];
    const file = readFileSync(resolve(process.cwd(), "src/snippets/split-brain/fenced-write.sql"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(recorded);
  });
});
