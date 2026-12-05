import { describe, expect, it } from "vitest";

import {
  allToAllMessages,
  Membership,
  retransmitLimit,
  suspicionTimeoutMs,
} from "@/snippets/gossip-protocol/swim";

describe("Membership", () => {
  it("lets suspect beat alive and dead beat suspect at the same incarnation", () => {
    const table = new Membership("a");
    expect(table.apply({ member: "b", state: "alive", incarnation: 1 })).not.toBeNull();
    expect(table.apply({ member: "b", state: "suspect", incarnation: 1 })).not.toBeNull();
    expect(table.stateOf("b")).toBe("suspect");
    expect(table.apply({ member: "b", state: "alive", incarnation: 1 })).toBeNull();
    expect(table.apply({ member: "b", state: "dead", incarnation: 1 })).not.toBeNull();
    expect(table.stateOf("b")).toBe("dead");
  });

  it("clears a suspicion only with a newer incarnation", () => {
    const table = new Membership("a");
    table.apply({ member: "b", state: "suspect", incarnation: 3 });
    expect(table.apply({ member: "b", state: "alive", incarnation: 4 })).toEqual({
      member: "b",
      state: "alive",
      incarnation: 4,
    });
    expect(table.stateOf("b")).toBe("alive");
    expect(table.apply({ member: "b", state: "suspect", incarnation: 2 })).toBeNull();
  });

  it("refutes a suspicion about itself with a higher incarnation", () => {
    const table = new Membership("a");
    expect(table.apply({ member: "a", state: "suspect", incarnation: 0 })).toEqual({
      member: "a",
      state: "alive",
      incarnation: 1,
    });
    expect(table.incarnation).toBe(1);
    expect(table.apply({ member: "a", state: "suspect", incarnation: 0 })).toBeNull();
    expect(table.apply({ member: "a", state: "alive", incarnation: 5 })).toBeNull();
    expect(table.stateOf("a")).toBe("alive");
  });

  it("ignores old news and brings a dead member back only at a higher incarnation", () => {
    const table = new Membership("a");
    table.apply({ member: "b", state: "dead", incarnation: 2 });
    expect(table.apply({ member: "b", state: "suspect", incarnation: 2 })).toBeNull();
    expect(table.apply({ member: "b", state: "alive", incarnation: 2 })).toBeNull();
    expect(table.apply({ member: "b", state: "alive", incarnation: 3 })).not.toBeNull();
    expect(table.stateOf("b")).toBe("alive");
    expect(table.stateOf("c")).toBeUndefined();
  });
});

describe("memberlist formulas", () => {
  it("scales the suspicion timeout with log10 of the cluster size", () => {
    expect(suspicionTimeoutMs(4, 8, 1_000)).toBe(4_000);
    expect(suspicionTimeoutMs(4, 128, 1_000)).toBeCloseTo(8_428.7, 0);
    expect(suspicionTimeoutMs(4, 1, 1_000)).toBe(4_000);
  });

  it("scales retransmits with log10(n + 1) and all-to-all load with n squared", () => {
    expect(retransmitLimit(4, 8)).toBe(4);
    expect(retransmitLimit(4, 128)).toBe(12);
    expect(allToAllMessages(8)).toBe(56);
    expect(allToAllMessages(128)).toBe(16_256);
  });
});
