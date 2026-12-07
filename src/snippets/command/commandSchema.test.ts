import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { encode, SetPrice } from "@/snippets/command/catalogCommands";
import schemaText from "@/snippets/command/command-message.schema.json?raw";

/*
 * research/verify/command/run.sh checks this schema with check-jsonschema 0.33.0
 * (`--check-metaschema`, then `--schemafile` on the messages the lab wrote and on three broken
 * ones: https://check-jsonschema.readthedocs.io/en/stable/usage.html). JSON Schema draft
 * 2020-12 keywords: required, additionalProperties, enum, if/then, $ref into $defs.
 */
const schema = JSON.parse(schemaText);
const results = readFileSync(resolve(process.cwd(), "evidence/verify/command/results.tsv"), "utf8");

describe("command-message.schema.json", () => {
  it("is a draft 2020-12 schema for the type, id and args of one queued command", () => {
    expect(schema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    expect(schema.required).toEqual(["type", "id", "args"]);
    expect(schema.additionalProperties).toBe(false);
    expect(schema.properties.type.enum).toEqual([
      "set-price",
      "rename",
      "adjust-stock",
      "apply-discount",
    ]);
  });

  it("gives every command type its own closed argument shape", () => {
    expect(schema.allOf).toHaveLength(schema.properties.type.enum.length);
    for (const rule of schema.allOf) {
      const ref: string = rule.then.properties.args.$ref;
      const def = schema.$defs[ref.replace("#/$defs/", "")];
      expect(def.additionalProperties, ref).toBe(false);
      expect(def.required[0], ref).toBe("sku");
    }
  });

  it("matches the message the TypeScript example writes", () => {
    const message = JSON.parse(encode("req-1", new SetPrice("mug", 990)));
    expect(Object.keys(message)).toEqual(schema.required);
    expect(Object.keys(message.args)).toEqual(schema.$defs.setPrice.required);
  });

  it("passed check-jsonschema in the recorded run", () => {
    expect(results).toContain("check_jsonschema\t0.33.0");
    expect(results).toContain("schema_metaschema\tOK");
    expect(results).toContain("schema_valid\tfiles=4 exit=0");
    expect(results).toContain("schema_invalid\tfiles=3 rejected=3");
  });
});
