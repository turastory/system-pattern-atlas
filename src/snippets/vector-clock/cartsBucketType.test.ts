import { describe, expect, it } from "vitest";

import config from "@/snippets/vector-clock/carts-bucket-type.json?raw";

/**
 * Bucket properties from the Riak KV 2.2.3 docs (read 2026-12-04):
 * - HTTP Set Bucket Properties: n_val (integer > 0), allow_mult and last_write_wins (booleans),
 *   r, w, dw, rw, precommit, postcommit, backend.
 *   https://docs.riak.com/riak/kv/2.2.3/developing/api/http/set-bucket-props/index.html
 * - Causal Context: dvv_enabled chooses dotted version vectors over vector clocks, and bucket
 *   types created in Riak 2.0 and later have it set to true.
 *   https://docs.riak.com/riak/kv/2.2.3/learn/concepts/causal-context/index.html
 * The file itself created bucket type "carts" with riak-admin in
 * research/verify/vector-clock/run.sh, and the type then reported allow_mult=true and
 * dvv_enabled=false (step 0).
 */
const PROPS = [
  "n_val",
  "allow_mult",
  "last_write_wins",
  "dvv_enabled",
  "r",
  "w",
  "dw",
  "rw",
  "precommit",
  "postcommit",
  "backend",
];

describe("carts-bucket-type.json", () => {
  const file = JSON.parse(config) as { props: Record<string, unknown> };

  it("sets only documented bucket properties", () => {
    expect(Object.keys(file)).toEqual(["props"]);
    for (const prop of Object.keys(file.props)) expect(PROPS, prop).toContain(prop);
    expect(Number.isInteger(file.props.n_val)).toBe(true);
    expect(file.props.n_val).toBeGreaterThan(0);
  });

  it("keeps concurrent writes as siblings versioned by vector clocks", () => {
    expect(file.props).toMatchObject({
      allow_mult: true,
      last_write_wins: false,
      dvv_enabled: false,
    });
  });
});
