import { describe, expect, it } from "vitest";

import config from "@/snippets/causal-consistency/setDefaultRWConcern.json?raw";

/**
 * Fields and values from the MongoDB Manual, setDefaultRWConcern (read 2026-12-04):
 * https://www.mongodb.com/docs/manual/reference/command/setDefaultRWConcern/
 * - defaultReadConcern supports only `level`, one of local, available, majority.
 * - defaultWriteConcern supports every `w` except 0.
 * Majority for both is what keeps all four causal guarantees during failures:
 * https://www.mongodb.com/docs/manual/core/causal-consistency-read-write-concerns/
 * The file itself ran on mongo:8.0 in research/verify/causal-consistency/run.sh (step 0), and
 * getDefaultRWConcern then reported majority for both.
 */
const FIELDS = [
  "setDefaultRWConcern",
  "defaultReadConcern",
  "defaultWriteConcern",
  "writeConcern",
  "comment",
];
const READ_LEVELS = ["local", "available", "majority"];

describe("setDefaultRWConcern.json", () => {
  const command = JSON.parse(config) as Record<string, unknown>;

  it("uses only the command's documented fields", () => {
    for (const field of Object.keys(command)) expect(FIELDS, field).toContain(field);
    expect(Object.keys(command)[0]).toBe("setDefaultRWConcern");
    expect(command.setDefaultRWConcern).toBe(1);
  });

  it("sets a documented read concern level and a non-zero w", () => {
    const read = command.defaultReadConcern as Record<string, unknown>;
    expect(Object.keys(read)).toEqual(["level"]);
    expect(READ_LEVELS).toContain(read.level);
    const write = command.defaultWriteConcern as Record<string, unknown>;
    expect(write.w).not.toBe(0);
  });

  it("makes majority the default for both, as causal sessions need", () => {
    expect(command).toMatchObject({
      defaultReadConcern: { level: "majority" },
      defaultWriteConcern: { w: "majority" },
    });
  });
});
