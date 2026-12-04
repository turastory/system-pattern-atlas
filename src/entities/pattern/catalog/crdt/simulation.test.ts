import { describe, expect, it } from "vitest";

import {
  diverged,
  inFlight,
  readValue,
  run,
  stateAt,
  THUMBNAIL_PARAMS,
  type TypeName,
} from "@/entities/pattern/catalog/crdt/simulation";

const endOf = (type: TypeName) => {
  const trace = run({ type });
  return stateAt(trace, trace.endsAt);
};

describe("crdt simulation", () => {
  it("starts every replica with the cart {milk}", () => {
    const trace = run({ type: "or-set" });
    const start = stateAt(trace, 0);
    expect(["r1", "r2", "r3"].map((name) => readValue(start.replicas[name as "r1"]))).toEqual([
      "milk",
      "milk",
      "milk",
    ]);
  });

  it("LWW register keeps Alice's later cart and loses Bob's eggs", () => {
    const end = endOf("lww-register");
    expect(diverged(end)).toBe(false);
    expect(readValue(end.replicas.r1)).toBe("");
    expect(end.reads).toEqual([{ client: "Carol", at: 2_400, value: "", siblings: 1 }]);
  });

  it("multi-value register keeps both carts; the union brings milk back", () => {
    const end = endOf("mv-register");
    expect(diverged(end)).toBe(false);
    const r3 = end.replicas.r3;
    if (r3.type !== "mv-register") throw new Error("expected a register");
    expect(r3.state.map((version) => version.value)).toEqual([["milk", "eggs"], []]);
    expect(end.reads[0]).toMatchObject({ value: "milk,eggs", siblings: 2 });
  });

  it("OR-Set keeps the add and the remove on every replica", () => {
    const trace = run({ type: "or-set" });
    expect(readValue(stateAt(trace, 800).replicas.r3)).toBe("milk,eggs");
    expect(readValue(stateAt(trace, 1_400).replicas.r3)).toBe("eggs");
    expect(diverged(stateAt(trace, 1_899))).toBe(true);
    const end = stateAt(trace, trace.endsAt);
    expect(diverged(end)).toBe(false);
    expect(readValue(end.replicas.r2)).toBe("eggs");
    const r2 = end.replicas.r2;
    if (r2.type !== "or-set") throw new Error("expected a set");
    expect(r2.state.removed).toEqual(["a0"]);
  });

  it("G-Counter ends at 5 everywhere despite a late old state and a repeat", () => {
    const trace = run({ type: "g-counter" });
    expect(readValue(stateAt(trace, 1_400).replicas.r3)).toBe("5");
    // Alice's older state (1) and Bob's repeat reach r3 at 1.8 s and change nothing.
    expect(
      trace.messages.filter((message) => message.to === "r3" && message.arrivesAt === 1_800),
    ).toHaveLength(2);
    const end = stateAt(trace, trace.endsAt);
    expect(diverged(end)).toBe(false);
    expect(end.replicas.r3).toEqual({ type: "g-counter", state: { r1: 2, r2: 3 } });
    expect(end.reads[0]?.value).toBe("5");
  });

  it("has messages in flight mid-run and none at the end", () => {
    const trace = run(THUMBNAIL_PARAMS);
    expect(inFlight(trace, 600).length).toBeGreaterThan(0);
    expect(inFlight(trace, trace.endsAt)).toEqual([]);
  });
});
