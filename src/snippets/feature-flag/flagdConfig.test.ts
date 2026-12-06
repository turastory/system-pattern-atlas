import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import config from "@/snippets/feature-flag/flags.flagd.json?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/feature-flag/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cells = (node: string, metric: string) =>
  rows.filter((cells) => cells[5] === node && cells[6] === metric);

describe("feature-flag flags.flagd.json", () => {
  it("is the file flagd evaluated in the recorded runs", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/feature-flag/flags.flagd.json"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(
      cells("file", "snippet_sha256")[0]?.[7],
    );
  });

  it("gave flagd's answers the page describes", () => {
    expect(cells("flagd", "share")[0]?.[7]).toBe("1999");
    expect(cells("flagd", "changed_after_restart")[0]?.[7]).toBe("0");
    const notes = cells("flagd", "evaluate").map((cells) => cells[8]);
    expect(notes).toContain("flag=checkout-v2 key=qa-1 variant=on reason=TARGETING_MATCH");
    expect(notes).toContain("flag=checkout-v2 key=(empty) variant=off reason=DEFAULT");
    expect(notes).toContain("flag=recommendations key=user-1 variant=- reason=DISABLED");
  });

  it("targets two users, splits the rest 20/80 and keeps a disabled flag", () => {
    const { flags } = JSON.parse(config) as {
      flags: Record<string, { state: string; defaultVariant: string; targeting?: unknown }>;
    };
    expect(flags["checkout-v2"]?.state).toBe("ENABLED");
    expect(JSON.stringify(flags["checkout-v2"]?.targeting)).toContain(
      '"fractional":[["on",20],["off",80]]',
    );
    expect(flags.recommendations?.state).toBe("DISABLED");
  });
});
