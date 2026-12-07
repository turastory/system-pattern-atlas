import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import schemaText from "@/snippets/abstract-factory/infra.schema.json?raw";

/*
 * research/verify/abstract-factory/run.sh checks this schema with check-jsonschema 0.40.0
 * (--check-metaschema) and validates the lab's config files with it: the two family configs
 * pass, the four per-product configs fail, and of three probes only {"family": "memory"} passes.
 * JSON Schema 2020-12 keywords: required, additionalProperties, enum.
 */
const schema = JSON.parse(schemaText);
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/abstract-factory/results.tsv"),
  "utf8",
);

describe("abstract-factory infra.schema.json", () => {
  it("is a JSON Schema 2020-12 document", () => {
    expect(schema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
  });

  it("allows one family setting and no setting per product", () => {
    const infra = schema.properties.infra;
    expect(infra.required).toEqual(["family"]);
    expect(infra.additionalProperties).toBe(false);
    expect(Object.keys(infra.properties)).toEqual(["family"]);
    expect(infra.properties.family.enum).toEqual(["cloud", "local", "memory"]);
  });

  it("passed check-jsonschema on the recorded configs", () => {
    expect(results).toContain("check_jsonschema\t0.40.0");
    expect(results).toContain("schema_metaschema\tOK");
    expect(results).toContain("schema_factory\tvalid=2 invalid=0");
    expect(results).toContain("schema_perproduct\tvalid=0 invalid=4");
    expect(results).toContain("schema_probe\tvalid=1 invalid=2");
  });
});
