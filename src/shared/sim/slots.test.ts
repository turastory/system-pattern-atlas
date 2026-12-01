import { describe, expect, it } from "vitest";

import { SlotTracker, type SlotItem } from "@/shared/sim/slots";

const item = (id: number, startedAt: number, endedAt: number | null = null): SlotItem => ({
  id,
  startedAt,
  endedAt,
});

describe("SlotTracker", () => {
  it("keeps an item in its slot while others finish", () => {
    const slots = new SlotTracker(3);
    slots.update([item(1, 0), item(2, 10), item(3, 20)]);
    slots.update([item(1, 0, 30), item(2, 10), item(3, 20)]);
    expect(slots.holders.map((holder) => holder?.id)).toEqual([1, 2, 3]);
    expect(slots.holders[0]?.endedAt).toBe(30);
    expect(slots.busy).toBe(2);
  });

  it("gives a new item the lowest slot freed before it started", () => {
    const slots = new SlotTracker(3);
    slots.update([item(1, 0), item(2, 10), item(3, 20)]);
    // 1 ended at 30, 2 at 50; 4 starts at 40 so only slot 0 was free then.
    slots.update([item(1, 0, 30), item(2, 10, 50), item(3, 20), item(4, 40)]);
    expect(slots.holders.map((holder) => holder?.id)).toEqual([4, 2, 3]);
  });

  it("places items that started and finished between two updates in start order", () => {
    const slots = new SlotTracker(2);
    slots.update([item(2, 5, 9), item(1, 0, 4), item(3, 6)]);
    expect(slots.holders.map((holder) => holder?.id)).toEqual([2, 3]);
  });

  it("keeps a finished holder after the model forgets it", () => {
    const slots = new SlotTracker(1);
    slots.update([item(1, 0, 10)]);
    slots.update([]);
    expect(slots.holders[0]?.id).toBe(1);
  });
});
