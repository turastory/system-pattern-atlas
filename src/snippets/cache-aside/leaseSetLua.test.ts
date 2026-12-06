import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { LEASE_SET_SCRIPT } from "@/snippets/cache-aside/cacheAside";
import lua from "@/snippets/cache-aside/lease-set.lua?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(resolve(process.cwd(), "evidence/verify/cache-aside/results.tsv"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const row = (run: string, node: string, metric: string) =>
  rows.find((cells) => cells[0] === run && cells[5] === node && cells[6] === metric)?.[7];

describe("cache-aside lease-set.lua", () => {
  it("is the script cacheAside.ts sends, without the comments", () => {
    const body = lua
      .split("\n")
      .filter((line) => !line.startsWith("--"))
      .join("\n")
      .trim();
    expect(body).toBe(LEASE_SET_SCRIPT);
  });

  it("is the file of the recorded run, where it refused R1's late value and stored R2's", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/cache-aside/lease-set.lua"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(
      row("ca/lease", "file", "snippet_sha256"),
    );
    expect(row("ca/lease", "R1", "set")).toBe("0");
    expect(row("ca/lease", "R2", "result")).toBe("1107");
  });
});
