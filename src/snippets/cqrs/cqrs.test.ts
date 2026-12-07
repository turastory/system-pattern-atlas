import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  placeOrderInline,
  project,
  ReadModel,
  rebuild,
  waitForPosition,
  WriteModel,
  type OrderLine,
} from "@/snippets/cqrs/cqrs";

const lines: readonly OrderLine[] = [
  { productId: 2, productName: "product-0002", quantity: 1, unitPrice: 1_074 },
  { productId: 7, productName: "product-0007", quantity: 2, unitPrice: 1_259 },
];

describe("cqrs read model", () => {
  it("misses a fresh order until the projector runs", () => {
    const write = new WriteModel();
    const read = new ReadModel();
    const { orderId, position } = write.placeOrder(42, lines, 1);
    expect(read.has(orderId)).toBe(false);
    expect(project(write, read, 100)).toBe(position);
    expect(read.myOrders(42)).toEqual([
      {
        orderId,
        customerId: 42,
        placedAt: 1,
        itemCount: 3,
        total: 3_592,
        productNames: "product-0002, product-0007",
      },
    ]);
  });

  it("sees the order at once when the projection runs inline", () => {
    const write = new WriteModel();
    const read = new ReadModel();
    const { orderId } = placeOrderInline(write, read, 42, lines);
    expect(read.has(orderId)).toBe(true);
  });

  it("rebuilds the same rows from the events", () => {
    const write = new WriteModel();
    const read = new ReadModel();
    for (let i = 0; i < 12; i++) write.placeOrder(i % 3, lines, i);
    project(write, read, 100);
    const before = read.myOrders(1);
    expect(rebuild(write, read, 5)).toBe(3);
    expect(read.myOrders(1)).toEqual(before);
    expect(read.size).toBe(12);
  });

  it("ignores an event it has already applied", () => {
    const write = new WriteModel();
    const read = new ReadModel();
    write.placeOrder(1, lines);
    project(write, read, 1);
    read.apply(write.eventsAfter(0, 1)[0]!);
    expect(read.size).toBe(1);
  });
});

describe("cqrs waitForPosition", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("resolves once the projector passes the command's position", async () => {
    const write = new WriteModel();
    const read = new ReadModel();
    const { position } = write.placeOrder(7, lines);
    const waiting = waitForPosition(read, position, { timeoutMs: 500, pollMs: 5 });
    setTimeout(() => project(write, read, 100), 100);
    await vi.advanceTimersByTimeAsync(120);
    await expect(waiting).resolves.toBe(true);
  });

  it("gives up after the timeout when the projector is stopped", async () => {
    const read = new ReadModel();
    const waiting = waitForPosition(read, 1, { timeoutMs: 50, pollMs: 5 });
    await vi.advanceTimersByTimeAsync(60);
    await expect(waiting).resolves.toBe(false);
  });
});
