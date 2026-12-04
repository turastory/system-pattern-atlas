import { describe, expect, it } from "vitest";

import {
  compatible,
  findCycle,
  LockTable,
  TwoPhaseRuleError,
} from "@/snippets/two-phase-locking/twoPhaseLocking";

describe("LockTable", () => {
  it("lets shared locks coexist and blocks an exclusive one", () => {
    expect(compatible("S", "S")).toBe(true);
    expect(compatible("S", "X")).toBe(false);
    expect(compatible("X", "S")).toBe(false);
    const table = new LockTable();
    expect(table.request("T1", "x", "S")).toEqual({ granted: true });
    expect(table.request("T2", "x", "S")).toEqual({ granted: true });
    expect(table.request("T2", "x", "X")).toEqual({ granted: false, blockers: ["T1"] });
  });

  it("upgrades S to X when no one else holds the item", () => {
    const table = new LockTable();
    table.request("T1", "x", "S");
    expect(table.request("T1", "x", "X")).toEqual({ granted: true });
    expect(table.locksOf("T1")).toEqual([{ item: "x", mode: "X" }]);
  });

  it("refuses a new lock after the first release (two phase rule)", () => {
    const table = new LockTable();
    table.request("T1", "x", "X");
    table.release("T1", "x");
    expect(() => table.request("T1", "y", "S")).toThrow(TwoPhaseRuleError);
  });

  it("allows it when the rule is turned off", () => {
    const table = new LockTable({ twoPhase: false });
    table.request("T1", "x", "X");
    table.release("T1", "x");
    expect(table.request("T1", "y", "S")).toEqual({ granted: true });
  });

  it("releases everything at once at commit (Strict 2PL)", () => {
    const table = new LockTable();
    table.request("T1", "x", "X");
    table.request("T1", "y", "X");
    table.releaseAll("T1");
    expect(table.locksOf("T1")).toEqual([]);
    expect(table.holdersOf("x")).toEqual([]);
  });
});

describe("findCycle", () => {
  it("finds the deadlock of two transactions waiting for each other", () => {
    expect(findCycle({ T1: ["T2"], T2: ["T1"] }, "T2")).toEqual(["T2", "T1"]);
  });

  it("finds nothing when only one waits", () => {
    expect(findCycle({ T2: ["T1"] }, "T2")).toBeNull();
  });
});
