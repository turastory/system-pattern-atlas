import { describe, expect, it } from "vitest";

import {
  chooseMitigation,
  drain,
  drainCheck,
  setServers,
} from "@/snippets/mitigate-first/mitigation";
import conf from "@/snippets/mitigate-first/nginx.conf?raw";

const kinds = (actions: readonly { kind: string }[]) => actions.map((action) => action.kind);

describe("mitigate-first chooseMitigation", () => {
  it("turns the flag off first, then rolls back, and investigates last", () => {
    const { actions } = chooseMitigation({
      recentChange: { flag: "new-checkout", rollbackSafe: true },
      instances: 1,
      badInstances: 0,
      perInstanceRps: 160,
      loadRps: 100,
    });
    expect(kinds(actions)).toEqual(["flag-off", "rollback", "investigate"]);
  });

  it("skips a rollback the previous version cannot survive", () => {
    const { actions, skipped } = chooseMitigation({
      recentChange: { rollbackSafe: false },
      instances: 1,
      badInstances: 0,
      perInstanceRps: 160,
      loadRps: 100,
    });
    expect(kinds(actions)).toEqual(["investigate"]);
    expect(kinds(skipped)).toEqual(["rollback"]);
  });

  it("drains one bad instance of three when two can carry the load", () => {
    const situation = { instances: 3, badInstances: 1, perInstanceRps: 160, loadRps: 150 };
    expect(drainCheck(situation)).toMatchObject({ remainingRps: 320, safe: true, add: 0 });
    expect(chooseMitigation(situation).actions[0]).toEqual({ kind: "drain", count: 1 });
  });

  it("adds an instance before draining when the rest would be overloaded", () => {
    const situation = { instances: 3, badInstances: 1, perInstanceRps: 160, loadRps: 380 };
    const check = drainCheck(situation);
    expect(check.utilization).toBeCloseTo(1.1875);
    expect(check).toMatchObject({ safe: false, add: 1 });
    const { actions, skipped } = chooseMitigation(situation);
    expect(actions[0]).toEqual({ kind: "upsize-then-drain", add: 1, count: 1 });
    expect(skipped[0]?.reason).toBe("the rest would run at 119% of capacity");
    expect(drainCheck({ ...situation, instances: 4 })).toMatchObject({ safe: true, add: 0 });
  });

  it("never drains every instance", () => {
    const { actions } = chooseMitigation({
      instances: 3,
      badInstances: 3,
      perInstanceRps: 160,
      loadRps: 100,
    });
    expect(kinds(actions)).toEqual(["investigate"]);
  });
});

describe("mitigate-first nginx edits", () => {
  it("marks one server down and leaves the others", () => {
    const drained = drain(conf, "mf-c:8080");
    expect(drained).toContain("server mf-c:8080 down;");
    expect(drained).toContain("server mf-a:8080;");
    expect(drain(drained, "mf-c:8080")).toBe(drained);
    expect(() => drain(conf, "mf-z:8080")).toThrow("no server mf-z:8080");
  });

  it("replaces the servers for a rollback or an added instance", () => {
    const one = setServers(conf, ["mf-v1:8080"]);
    expect(one.match(/server mf-/g)).toHaveLength(1);
    expect(one).toContain("    server mf-v1:8080;\n    keepalive 64;");
    const four = setServers(conf, ["mf-a:8080", "mf-b:8080", "mf-c:8080", "mf-d:8080"]);
    expect(drain(four, "mf-c:8080").match(/server mf-.*;/g)).toEqual([
      "server mf-a:8080;",
      "server mf-b:8080;",
      "server mf-c:8080 down;",
      "server mf-d:8080;",
    ]);
  });
});
