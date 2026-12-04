import { describe, expect, it } from "vitest";

import { compareTimestamps, LamportClock } from "@/snippets/lamport-clock/lamportClock";

describe("LamportClock", () => {
  it("increments between local events", () => {
    const p1 = new LamportClock("P1");
    expect(p1.tick().counter).toBe(1);
    expect(p1.tick().counter).toBe(2);
  });

  it("jumps past the timestamp of a received message", () => {
    const p1 = new LamportClock("P1");
    const p2 = new LamportClock("P2");
    p1.tick();
    const sent = p1.tick();
    p2.tick();
    expect(p2.receive(sent)).toEqual({ counter: 3, process: "P2" });
  });

  it("keeps its own counter when the message is older", () => {
    const p1 = new LamportClock("P1");
    const p2 = new LamportClock("P2");
    const sent = p1.tick();
    for (let i = 0; i < 5; i += 1) p2.tick();
    expect(p2.receive(sent).counter).toBe(6);
  });

  it("gives concurrent events counters that look ordered", () => {
    const p1 = new LamportClock("P1");
    const p3 = new LamportClock("P3");
    const a = p1.tick();
    p3.tick();
    p3.tick();
    const g = p3.tick();
    // a and g never exchanged a message, yet C(a) < C(g).
    expect(a.counter).toBeLessThan(g.counter);
  });

  it("orders equal counters by process name", () => {
    const sorted = [
      { counter: 2, process: "P1" },
      { counter: 1, process: "P3" },
      { counter: 1, process: "P1" },
    ].toSorted(compareTimestamps);
    expect(sorted.map((stamp) => `${stamp.process}:${stamp.counter}`)).toEqual([
      "P1:1",
      "P3:1",
      "P1:2",
    ]);
  });
});
