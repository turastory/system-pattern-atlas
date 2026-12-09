import { describe, expect, it } from "vitest";

import { Store, type Delay } from "@/snippets/pacelc/pacelc";

/**
 * Three regions: the leader's (0), one 15 ms away (1) and one 60 ms away (2), with 50 ms between
 * 1 and 2 and 1 ms inside a region. The same network as pacelc_test.go.
 */
const wan: Delay = (from, to) => {
  const [a, b] = from < to ? [from, to] : [to, from];
  if (a === b) return 1;
  if (a === 0 && b === 1) return 15;
  if (a === 0 && b === 2) return 60;
  return 50;
};

describe("pacelc store", () => {
  it("acks an asynchronous write at once, and the far replica reads stale", () => {
    const store = new Store(3, { acks: 0, readFrom: [2] }, wan);
    expect(store.write(0).ackedAt).toBe(2);
    expect(store.read(10, 2)).toEqual({ invokedAt: 10, respondedAt: 12, version: 0, stale: true });
    // A read that begins the moment the write is acknowledged must see it.
    expect(store.read(2, 2).stale).toBe(true);
    expect(store.read(70, 2)).toMatchObject({ version: 1, stale: false });
  });

  it("reads fresh from the leader, across the WAN", () => {
    const store = new Store(3, { acks: 0, readFrom: [0] }, wan);
    store.write(0);
    const read = store.read(10, 2);
    expect(read.stale).toBe(false);
    expect(read.respondedAt - read.invokedAt).toBe(120);
  });

  it("waits for the farthest round trip when every follower must ack", () => {
    const store = new Store(3, { acks: 2, readFrom: [2] }, wan);
    const write = store.write(0);
    expect(write.ackedAt - write.invokedAt).toBe(122);
    expect(store.read(write.ackedAt, 2)).toMatchObject({ version: 1, stale: false });
  });

  it("misses the write with R = 1 on the far replica, and not with R + W > N", () => {
    const near = new Store(3, { acks: 1, readFrom: [2] }, wan);
    expect(near.write(0).ackedAt).toBe(32);
    expect(near.read(40, 2).stale).toBe(true);
    const quorum = new Store(3, { acks: 1, readFrom: [2, 1] }, wan);
    quorum.write(0);
    expect(quorum.read(40, 2)).toMatchObject({ stale: false, respondedAt: 140 });
  });

  it("applies versions in order on every replica", () => {
    let sent = false;
    const slowFirst: Delay = (from, to) => {
      if (from === 0 && to === 2 && !sent) {
        sent = true;
        return 200;
      }
      return wan(from, to);
    };
    const store = new Store(3, { acks: 0, readFrom: [2] }, slowFirst);
    store.write(0);
    expect(store.write(5).appliedAt[2]).toBeGreaterThanOrEqual(201);
  });
});
