import { describe, expect, it } from "vitest";

import {
  ClockOffsetError,
  compareHlc,
  HybridLogicalClock,
} from "@/snippets/hybrid-logical-clock/hlc";

/** A clock that reads whatever `time.now` holds. */
function manual(start: number) {
  const time = { now: start };
  return { time, read: () => time.now };
}

describe("HybridLogicalClock", () => {
  it("follows the physical clock while nothing else happens", () => {
    const a = manual(100);
    const clock = new HybridLogicalClock(a.read);
    expect(clock.now()).toEqual({ l: 100, c: 0 });
    a.time.now = 120;
    expect(clock.now()).toEqual({ l: 120, c: 0 });
  });

  it("counts events that happen before the physical clock moves", () => {
    const clock = new HybridLogicalClock(() => 100);
    clock.now();
    expect(clock.now()).toEqual({ l: 100, c: 1 });
    expect(clock.now()).toEqual({ l: 100, c: 2 });
  });

  it("stamps a receive after its send when the receiver's clock is behind", () => {
    const sender = new HybridLogicalClock(() => 120);
    const b = manual(110);
    const receiver = new HybridLogicalClock(b.read);
    const sent = sender.now();
    const received = receiver.receive(sent);
    expect(received).toEqual({ l: 120, c: 1 });
    expect(compareHlc(sent, received)).toBeLessThan(0);
    // Once the receiver's own clock passes l, the counter starts over.
    b.time.now = 125;
    expect(receiver.now()).toEqual({ l: 125, c: 0 });
  });

  it("takes the larger counter when local and remote l are equal", () => {
    const clock = new HybridLogicalClock(() => 90);
    clock.receive({ l: 100, c: 0 });
    expect(clock.receive({ l: 100, c: 5 })).toEqual({ l: 100, c: 6 });
  });

  it("refuses a message further ahead than maxOffset and keeps its clock", () => {
    const clock = new HybridLogicalClock(() => 140, 250);
    clock.now();
    expect(() => clock.receive({ l: 420, c: 0 })).toThrow(ClockOffsetError);
    expect(clock.now()).toEqual({ l: 140, c: 1 });
    expect(clock.receive({ l: 300, c: 0 })).toEqual({ l: 300, c: 1 });
  });
});
