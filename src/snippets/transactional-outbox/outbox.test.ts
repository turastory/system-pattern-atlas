import { describe, expect, it, vi } from "vitest";

import { Crash, FakeWorld } from "@/snippets/transactional-outbox/fakes";
import {
  handleOnce,
  placeOrder,
  relayOnce,
  runRelay,
  topicFor,
  type OutboxMessage,
  type OutboxStore,
  type Publisher,
} from "@/snippets/transactional-outbox/outbox";

const ORDER = { id: "o-1", customerId: "c-7", totalCents: 4200 };

describe("placeOrder", () => {
  it("commits the order and its message together", async () => {
    const world = new FakeWorld();
    const message = await placeOrder(world.orderDb, ORDER, () => "m-1");
    expect(world.orders.get("o-1")).toEqual(ORDER);
    expect(world.outbox).toEqual([{ message, sent: false }]);
    expect(message).toMatchObject({
      aggregateType: "order",
      aggregateId: "o-1",
      type: "OrderCreated",
    });
    expect(JSON.parse(message.payload)).toEqual(ORDER);
    expect(world.topic).toEqual([]); // nothing goes to the broker inside the transaction
  });

  it("rolls back both rows when the transaction fails before COMMIT", async () => {
    const world = new FakeWorld("insert");
    await expect(placeOrder(world.orderDb, ORDER)).rejects.toBeInstanceOf(Crash);
    expect(world.orders.size).toBe(0);
    expect(world.outbox).toEqual([]);
  });
});

describe("relayOnce", () => {
  it("publishes to outbox.event.<aggregatetype> with the aggregate id as key, then marks sent", async () => {
    const world = new FakeWorld();
    const message = await placeOrder(world.orderDb, ORDER, () => "m-1");
    expect(await relayOnce(world.store, world.publisher)).toBe(1);
    expect(topicFor(message)).toBe("outbox.event.order");
    expect(world.topic).toEqual([{ key: "o-1", message }]);
    expect(world.outbox[0]?.sent).toBe(true);
    expect(await relayOnce(world.store, world.publisher)).toBe(0);
  });

  it("publishes again after a crash between publish and mark-sent (at-least-once)", async () => {
    const world = new FakeWorld("publish");
    await placeOrder(world.orderDb, ORDER, () => "m-1");
    await expect(relayOnce(world.store, world.publisher)).rejects.toBeInstanceOf(Crash);
    expect(world.outbox[0]?.sent).toBe(false);
    await relayOnce(world.store, world.publisher); // the restarted relay
    expect(world.topic.map((record) => record.message.id)).toEqual(["m-1", "m-1"]);
  });

  it("stops at the first failed publish so later messages don't overtake it", async () => {
    const messages = ["a", "b", "c"].map((id): OutboxMessage => ({
      id,
      aggregateType: "order",
      aggregateId: "o-1",
      type: "T",
      payload: "{}",
    }));
    const sent: string[] = [];
    const published: string[] = [];
    const store: OutboxStore = {
      fetchUnsent: async () => messages.filter((message) => !sent.includes(message.id)),
      markSent: async (id) => void sent.push(id),
    };
    let failB = true;
    const publisher: Publisher = {
      publish: async (_topic, _key, message) => {
        if (message.id === "b" && failB) {
          failB = false;
          throw new Error("broker unavailable");
        }
        published.push(message.id);
      },
    };
    await expect(relayOnce(store, publisher)).rejects.toThrow("broker unavailable");
    expect(published).toEqual(["a"]);
    await relayOnce(store, publisher);
    expect(published).toEqual(["a", "b", "c"]);
  });
});

describe("runRelay", () => {
  it("keeps polling after a failed pass and sleeps between short batches", async () => {
    const world = new FakeWorld("publish");
    await placeOrder(world.orderDb, ORDER, () => "m-1");
    const controller = new AbortController();
    const sleep = vi.fn(async () => {
      if (sleep.mock.calls.length >= 2) controller.abort();
    });
    await runRelay(world.store, world.publisher, {
      pollIntervalMs: 500,
      signal: controller.signal,
      sleep,
    });
    expect(sleep).toHaveBeenCalledWith(500);
    expect(world.topic).toHaveLength(2); // the failed pass published once, the retry again
    expect(world.outbox[0]?.sent).toBe(true);
  });
});

describe("handleOnce", () => {
  it("applies a message once and skips copies with the same id", async () => {
    const world = new FakeWorld();
    const message = await placeOrder(world.orderDb, ORDER, () => "m-1");
    const apply = async (tx: { recordEffect(id: string): void }, item: OutboxMessage) =>
      tx.recordEffect(item.id);
    expect(await handleOnce(world.consumerDb, message, apply)).toBe("applied");
    expect(await handleOnce(world.consumerDb, message, apply)).toBe("duplicate");
    expect(world.applied).toEqual(["m-1"]);
  });

  it("records nothing when applying fails, so the redelivered copy is applied", async () => {
    const world = new FakeWorld();
    const message = await placeOrder(world.orderDb, ORDER, () => "m-1");
    const failing = async () => {
      throw new Error("downstream timeout");
    };
    await expect(handleOnce(world.consumerDb, message, failing)).rejects.toThrow(
      "downstream timeout",
    );
    expect(world.processed.size).toBe(0);
    expect(
      await handleOnce(world.consumerDb, message, async (tx, item) => tx.recordEffect(item.id)),
    ).toBe("applied");
  });
});
