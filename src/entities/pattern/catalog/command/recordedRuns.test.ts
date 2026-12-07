import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { COMMAND_TYPES, INVOKERS, RECORDED } from "@/entities/pattern/catalog/command/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/command/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    (meta[key] ?? "")
      .split(" ")
      .filter((pair) => pair.includes("="))
      .map((pair) => {
        const eq = pair.indexOf("=");
        return [pair.slice(0, eq), pair.slice(eq + 1)];
      }),
  );
const numbers = (key: string): Record<string, number | string> =>
  Object.fromEntries(
    Object.entries(fields(key)).map(([name, value]) => [
      name,
      /^-?[0-9]+$/.test(value) ? Number(value) : value,
    ]),
  );

describe("command recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.check_jsonschema).toBe(RECORDED.checkJsonschema);
  });

  it("counts how the invokers reach the catalog", () => {
    for (const [key, row] of [
      ["shape_direct-before", RECORDED.shape.directBefore],
      ["shape_direct-after", RECORDED.shape.directAfter],
      ["shape_command-before", RECORDED.shape.commandBefore],
      ["shape_command-after", RECORDED.shape.commandAfter],
    ] as const)
      expect(numbers(key), key).toMatchObject({
        invoker_receiver_calls: row.calls,
        invoker_action_cases: row.cases,
        command_types: row.commandTypes,
      });
    expect(fields("shape_direct-before").per_invoker).toBe(
      INVOKERS.map(
        (name, index) =>
          `${name}:${RECORDED.perInvoker.direct[index]?.calls}/${RECORDED.perInvoker.direct[index]?.cases}`,
      ).join(","),
    );
    expect(RECORDED.shape.commandAfter.commandTypes).toBe(COMMAND_TYPES.length);
  });

  it("records the diff of adding the discount", () => {
    for (const variant of ["direct", "command"] as const)
      expect(fields(`change_${variant}`).list).toBe(
        RECORDED.change[variant].map((d) => `${d.file}:+${d.added}-${d.removed}`).join(","),
      );
  });

  it("passes go vet and go test in every state", () => {
    for (const state of ["direct-before", "direct-after", "command-before", "command-after"])
      expect(meta[`test_${state}`], state).toBe("PASS");
  });

  it("records undo, drift, retries and serialization", () => {
    const { undo, drift, retry, deadLetter, serialize } = RECORDED;
    expect(fields("undo")).toEqual({
      tried: String(undo.tried),
      rejected: String(undo.rejected),
      recorded: String(undo.recorded),
      undone: String(undo.undone),
      start_restored: String(undo.startRestored),
      redone: String(undo.redone),
      end_restored: String(undo.endRestored),
    });
    for (const variant of ["stored", "inverse"] as const)
      expect(numbers(`drift_${variant}`), variant).toEqual({
        start: drift.start,
        cycles: drift.cycles,
        end: drift[variant].end,
        first_off_cycle: drift[variant].firstOffCycle,
      });
    for (const [key, row] of [
      ["retry_without_key", retry.withoutKey],
      ["retry_with_key", retry.withKey],
    ] as const)
      expect(numbers(key), key).toEqual({
        messages: retry.messages,
        deliveries: row.deliveries,
        executed: row.executed,
        stock_added: row.stockAdded,
      });
    expect(numbers("dead_letter")).toEqual({
      max_attempts: deadLetter.maxAttempts,
      deliveries: deadLetter.deliveries,
      dead_letters: deadLetter.deadLetters,
      executed: deadLetter.executed,
    });
    expect(fields("serialize")).toEqual({
      types: String(serialize.types),
      round_trip_equal: String(serialize.roundTripEqual),
      bytes: serialize.bytes.map((row) => `${row.type}:${row.bytes}`).join(","),
    });
    expect(fields("serialize_callback").error_type).toBe(serialize.callbackError);
  });

  it("records the schema checks", () => {
    expect(meta.schema_metaschema).toBe(RECORDED.schema.metaschema);
    expect(meta.schema_valid).toBe(`files=${RECORDED.schema.valid} exit=0`);
    expect(meta.schema_invalid).toBe(
      `files=${RECORDED.schema.invalid} rejected=${RECORDED.schema.rejected}`,
    );
  });
});
