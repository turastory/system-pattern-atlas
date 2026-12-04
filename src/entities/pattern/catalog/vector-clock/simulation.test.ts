import { describe, expect, it } from "vitest";

import {
  clockText,
  DEFAULT_PARAMS,
  run,
  stateAt,
  THUMBNAIL_PARAMS,
  THUMBNAIL_SCENARIO,
  type Params,
} from "@/entities/pattern/catalog/vector-clock/simulation";

const end = (params: Params) => {
  const trace = run(params);
  return stateAt(trace, trace.endsAt);
};
const kept = (params: Params) =>
  end(params).versions.map((version) => [version.value, clockText(version.clock)]);

describe("vector clock model", () => {
  it("replaces a version the writer had read", () => {
    expect(kept({ ...DEFAULT_PARAMS, scenario: "descend" })).toEqual([["milk,bread", "r1:1 r2:1"]]);
  });

  it("keeps the concurrent carts as siblings", () => {
    expect(kept({ ...DEFAULT_PARAMS, merge: false })).toEqual([
      ["milk,eggs", "r1:2"],
      ["milk,bread", "r1:1 r2:1"],
    ]);
  });

  it("replaces both siblings with Carol's merged cart", () => {
    const state = end(DEFAULT_PARAMS);
    expect(state.rows.find((row) => row.actor === "Carol" && row.kind === "read")?.values).toEqual([
      "milk,eggs",
      "milk,bread",
    ]);
    expect(kept(DEFAULT_PARAMS)).toEqual([["milk,eggs,bread", "r1:3 r2:1"]]);
  });

  it("loses Alice's eggs under last write wins", () => {
    expect(end({ ...DEFAULT_PARAMS, scenario: "lww" }).versions.map((v) => v.value)).toEqual([
      "milk,bread",
    ]);
  });

  it("makes v3 look concurrent with v1 once n1's entry is dropped", () => {
    const full = { ...DEFAULT_PARAMS, scenario: "truncate" } as const;
    expect(kept(full)).toEqual([["v3", "n1:1 n2:1 n3:1"]]);
    expect(kept({ ...full, maxEntries: 2 })).toEqual([
      ["v1", "n1:1"],
      ["v3", "n2:1 n3:1"],
    ]);
  });

  it("lists only the steps that have happened", () => {
    const trace = run(DEFAULT_PARAMS);
    expect(stateAt(trace, 1_399).rows).toHaveLength(2);
    expect(stateAt(trace, 1_400).rows.at(-1)?.clock).toEqual({ r1: 2 });
  });

  it("loops the thumbnail over the merge run", () => {
    expect(run(THUMBNAIL_PARAMS).endsAt).toBe(THUMBNAIL_SCENARIO.endsAt);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_000);
  });
});
