import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  diverged,
  inFlight,
  run,
  stateAt,
  THUMBNAIL_PARAMS,
  THUMBNAIL_SCENARIO,
  type Params,
} from "@/entities/pattern/catalog/causal-consistency/simulation";

const forum = (overrides: Partial<Params>) => run({ ...DEFAULT_PARAMS, ...overrides });
const concurrent = (conflict: Params["conflict"]) =>
  run({ ...DEFAULT_PARAMS, scenario: "concurrent", conflict });

describe("causal consistency model", () => {
  it("applies everything everywhere when the question arrives in time", () => {
    const trace = forum({ checkDependencies: false, slowPost: false });
    const end = stateAt(trace, trace.endsAt);
    expect(end.reads.map((read) => [read.client, read.values, read.violation])).toEqual([
      ["Bob", { post: "q" }, false],
      ["Carol", { post: "q", reply: "r" }, false],
      ["Carol", { post: "q", reply: "r" }, false],
    ]);
  });

  it("shows Carol the reply without the question when replicas apply on arrival", () => {
    const trace = forum({ checkDependencies: false });
    const end = stateAt(trace, trace.endsAt);
    expect(end.reads[1]).toMatchObject({
      client: "Carol",
      at: 2_400,
      values: { post: undefined, reply: "r" },
      violation: true,
    });
    expect(end.reads[2]?.violation).toBe(false);
  });

  it("holds the reply at r3 until the question arrives when dependencies are checked", () => {
    const trace = forum({});
    expect(stateAt(trace, 2_100).replicas.r3).toEqual({
      values: { post: undefined, reply: undefined },
      held: ["r"],
    });
    expect(stateAt(trace, 2_050).last).toEqual({ kind: "arrive", id: "r", to: "r3", held: true });
    expect(stateAt(trace, 3_000).replicas.r3).toEqual({
      values: { post: "q", reply: "r" },
      held: [],
    });
    const end = stateAt(trace, trace.endsAt);
    expect(end.reads.slice(1).map((read) => [read.values, read.violation])).toEqual([
      [{ post: undefined, reply: undefined }, false],
      [{ post: "q", reply: "r" }, false],
    ]);
  });

  it("gives the reply the question as a dependency because Bob read it first", () => {
    const trace = forum({});
    expect(stateAt(trace, 1_600).replicas.r2.values).toEqual({ post: "q", reply: "r" });
    expect(inFlight(trace, 2_000).map((message) => [message.id, message.to])).toEqual([
      ["q", "r3"],
      ["r", "r1"],
    ]);
  });

  it("leaves concurrent writes diverged in arrival order", () => {
    const trace = concurrent("arrival-order");
    const end = stateAt(trace, trace.endsAt);
    expect(end.reads.map((read) => [read.client, read.values.title])).toEqual([
      ["Alice", "b"],
      ["Bob", "a"],
      ["Carol", "b"],
    ]);
    expect(diverged(end)).toBe(true);
  });

  it("converges concurrent writes with last writer wins", () => {
    const trace = concurrent("last-writer-wins");
    const end = stateAt(trace, trace.endsAt);
    expect(end.reads.map((read) => read.values.title)).toEqual(["b", "b", "b"]);
    expect(diverged(end)).toBe(false);
    // Mid-run the replicas still differ: r2 has not received a yet and r1 not b.
    expect(diverged(stateAt(trace, 1_000))).toBe(true);
  });

  it("loops the thumbnail on the held reply", () => {
    expect(THUMBNAIL_PARAMS).toEqual({
      scenario: "forum",
      checkDependencies: true,
      conflict: "last-writer-wins",
      slowPost: true,
    });
    expect(run(THUMBNAIL_PARAMS).endsAt).toBe(THUMBNAIL_SCENARIO.endsAt);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_000);
  });
});
