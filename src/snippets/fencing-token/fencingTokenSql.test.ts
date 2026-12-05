import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/fencing-token/fencing-token.sql?raw";

describe("fencing-token fencing-token.sql", () => {
  const code = sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join(" ")
    .replace(/\s+/g, " ");

  it("takes tokens from a sequence and grants only a free or expired lock", () => {
    expect(code).toContain("nextval('fence_seq')");
    expect(code).toContain("ON CONFLICT (name) DO UPDATE");
    expect(code).toContain("WHERE l.expires_at < clock_timestamp()");
  });

  it("updates only when the stored fence is not greater than the token", () => {
    expect(code).toContain("WHERE id = doc_id AND fence <= write_token");
    expect(code).toContain("SET body = new_body, fence = write_token");
  });

  it("is the file the recorded run loaded", () => {
    // Vitest runs from site/; the recorded runs are copied next to it under evidence/.
    const rows = readFileSync(
      resolve(process.cwd(), "evidence/verify/fencing-token/results.tsv"),
      "utf8",
    )
      .split("\n")
      .map((line) => line.split("\t"));
    const recorded = rows.find((cells) => cells[6] === "snippet_sha256")?.[7];
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/fencing-token/fencing-token.sql"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(recorded);
  });
});
