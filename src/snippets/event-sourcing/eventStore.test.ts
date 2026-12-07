import { describe, expect, it } from "vitest";

import {
  EMPTY,
  InsufficientFundsError,
  load,
  MemoryEventStore,
  replay,
  SnapshotStore,
  stateAt,
  upcast,
  withdraw,
  WrongExpectedVersionError,
  type NewEvent,
} from "@/snippets/event-sourcing/eventStore";

const deposit = (amount: number): NewEvent => ({
  type: "Deposited",
  schemaVersion: 2,
  data: { money: { amount, currency: "KRW" } },
});

describe("event-sourcing event store", () => {
  it("folds the stream into the current state", () => {
    const store = new MemoryEventStore();
    store.append("acct", 0, [{ type: "Opened", schemaVersion: 2, data: {} }, deposit(100_000)]);
    withdraw(store, "acct", load(store, "acct").state, 30_000);
    expect(load(store, "acct")).toEqual({ state: { balance: 70_000, version: 3 }, eventsRead: 3 });
  });

  it("refuses an append from a writer that loaded an older version", () => {
    // As in the recorded race: both load version 1 with 100,000; A withdraws 70,000 first.
    const store = new MemoryEventStore();
    store.append("acct", 0, [deposit(100_000)]);
    const a = load(store, "acct").state;
    const b = load(store, "acct").state;
    expect(withdraw(store, "acct", a, 70_000)).toBe(2);
    expect(() => withdraw(store, "acct", b, 50_000)).toThrow(WrongExpectedVersionError);
    // B reloads and decides again on the new balance.
    const reloaded = load(store, "acct").state;
    expect(reloaded.balance).toBe(30_000);
    expect(() => withdraw(store, "acct", reloaded, 50_000)).toThrow(InsufficientFundsError);
    expect(store.version("acct")).toBe(2);
  });

  it("reads only the events after the latest snapshot and reaches the same state", () => {
    const store = new MemoryEventStore();
    const snapshots = new SnapshotStore();
    for (let i = 1; i <= 2_050; i++) {
      store.append("acct", i - 1, [deposit(10)]);
      if (i % 1_000 === 0) snapshots.save("acct", load(store, "acct", snapshots).state);
    }
    const full = load(store, "acct");
    const fast = load(store, "acct", snapshots);
    expect(full.eventsRead).toBe(2_050);
    expect(fast.eventsRead).toBe(50);
    expect(fast.state).toEqual(full.state);
  });

  it("upcasts v1 events on read and leaves them stored as v1", () => {
    const store = new MemoryEventStore();
    const v1: NewEvent = { type: "Deposited", schemaVersion: 1, data: { amount: 1_000 } };
    store.append("acct", 0, [v1, v1, v1, deposit(1_000), deposit(1_000)]);
    const events = store.read("acct");
    expect(replay(events, EMPTY, false).balance).toBe(2_000);
    expect(replay(events).balance).toBe(5_000);
    expect(events.filter((event) => event.schemaVersion === 1)).toHaveLength(3);
    expect(upcast(v1).data).toEqual({ money: { amount: 1_000, currency: "KRW" } });
  });

  it("answers the state as of a past time", () => {
    const store = new MemoryEventStore();
    const at = (hour: number) => Date.UTC(2026, 11, 1, hour);
    store.append("acct", 0, [{ type: "Opened", schemaVersion: 2, data: {} }], at(0));
    store.append("acct", 1, [deposit(100_000)], at(1));
    withdraw(store, "acct", load(store, "acct").state, 30_000, at(2));
    store.append("acct", 3, [deposit(5_000)], at(3));
    expect(stateAt(store, "acct", at(1) + 1_800_000).balance).toBe(100_000);
    expect(stateAt(store, "acct", at(2) + 1_800_000).balance).toBe(70_000);
    expect(load(store, "acct").state.balance).toBe(75_000);
  });
});
