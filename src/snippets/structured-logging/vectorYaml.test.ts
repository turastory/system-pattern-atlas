import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/structured-logging/vector.yaml?raw";

/*
 * research/verify/structured-logging/run.mjs runs `vector validate` (timberio/vector:0.63.0-debian)
 * on this file, then runs it over the slog JSON log, and records the results.
 */
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/structured-logging/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (metric: string) =>
  rows.find((cells) => cells[0] === "sl/vector" && cells[6] === metric)?.[7] ?? "";

interface Component {
  readonly type: string;
  readonly inputs?: readonly string[];
  readonly [key: string]: unknown;
}
const doc = parse(config) as {
  sources: Record<string, Component>;
  transforms: Record<string, Component>;
  sinks: Record<string, Component>;
};

describe("structured-logging vector.yaml", () => {
  it("is the file vector validate accepted and the recorded run used", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/structured-logging/vector.yaml"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("snippet_sha256"));
    expect(cell("validate")).toBe("Validated");
    expect(cell("misses")).toBe("0");
    expect(cell("false_matches")).toBe("0");
  });

  it("parses JSON, then filters on fields, not on text", () => {
    const { parsed, checkout_5xx: filter } = doc.transforms;
    expect(parsed).toMatchObject({ type: "remap", inputs: ["app_logs"], drop_on_error: true });
    expect(String(parsed!.source)).toContain("parse_json!");
    expect(filter).toMatchObject({ type: "filter", inputs: ["parsed"] });
    expect(String(filter!.condition)).toContain('.route == "/checkout"');
    expect(String(filter!.condition)).toContain(">= 500");
    expect(doc.sinks.checkout_errors).toMatchObject({ type: "file", inputs: ["checkout_5xx"] });
  });
});
