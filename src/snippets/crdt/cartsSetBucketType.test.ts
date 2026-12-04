import { describe, expect, it } from "vitest";

import config from "@/snippets/crdt/carts-set-bucket-type.json?raw";

/**
 * Bucket properties from the Riak KV 2.2.3 docs (read 2026-12-04):
 * - Data Types: a bucket type for a data type sets `datatype` to counter, map, set or hll, and
 *   needs allow_mult true and last_write_wins false (both defaults).
 *   https://docs.riak.com/riak/kv/2.2.3/developing/data-types/index.html
 * - HTTP Set Bucket Properties: n_val (integer > 0), allow_mult, last_write_wins.
 *   https://docs.riak.com/riak/kv/2.2.3/developing/api/http/set-bucket-props/index.html
 * research/verify/crdt/run.sh created bucket type "carts" from this file with riak-admin on
 * Riak KV 2.2.3, and riak-admin bucket-type status then reported datatype: set (step 0 of
 * riak-results.tsv).
 */
const PROPS = ["datatype", "n_val", "allow_mult", "last_write_wins"];
const DATATYPES = ["counter", "map", "set", "hll"];

describe("carts-set-bucket-type.json", () => {
  const file = JSON.parse(config) as { props: Record<string, unknown> };

  it("sets only documented bucket properties", () => {
    expect(Object.keys(file)).toEqual(["props"]);
    for (const prop of Object.keys(file.props)) expect(PROPS, prop).toContain(prop);
    expect(Number.isInteger(file.props.n_val)).toBe(true);
    expect(file.props.n_val).toBeGreaterThan(0);
  });

  it("stores Riak sets with the properties data types require", () => {
    expect(DATATYPES).toContain(file.props.datatype);
    expect(file.props).toMatchObject({
      datatype: "set",
      allow_mult: true,
      last_write_wins: false,
    });
  });
});
