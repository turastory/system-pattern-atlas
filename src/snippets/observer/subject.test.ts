import { EventEmitter } from "node:events";

import { describe, expect, it } from "vitest";

import { Subject } from "@/snippets/observer/subject";

interface OrderPlaced {
  readonly id: string;
  readonly cents: number;
}

const order: OrderPlaced = { id: "A1", cents: 12_000 };

describe("Subject", () => {
  it("notifies subscribers in subscription order until they unsubscribe", () => {
    const subject = new Subject<OrderPlaced>();
    const log: string[] = [];
    subject.subscribe((e) => log.push(`email ${e.id}`));
    const stop = subject.subscribe((e) => log.push(`loyalty ${e.cents / 100}`));
    subject.notify(order);
    stop();
    subject.notify({ id: "A2", cents: 3_000 });
    expect(log).toEqual(["email A1", "loyalty 120", "email A2"]);
    expect(subject.size).toBe(1);
  });

  it("removes a listener when its component's signal aborts", () => {
    const subject = new Subject<OrderPlaced>();
    for (let i = 0; i < 1_000; i += 1) {
      const unmount = new AbortController();
      subject.subscribe(() => {}, { signal: unmount.signal });
      unmount.abort();
    }
    expect(subject.size).toBe(0);
  });

  it("keeps every forgotten listener", () => {
    const subject = new Subject<OrderPlaced>();
    for (let i = 0; i < 1_000; i += 1) subject.subscribe(() => {});
    expect(subject.size).toBe(1_000);
  });

  it("keeps notifying the rest when one listener throws", () => {
    const subject = new Subject<OrderPlaced>();
    const called: string[] = [];
    subject.subscribe(() => called.push("email"));
    subject.subscribe(() => {
      called.push("analytics");
      throw new Error("analytics down");
    });
    subject.subscribe(() => called.push("loyalty"));
    const result = subject.notify(order);
    expect(called).toEqual(["email", "analytics", "loyalty"]);
    expect(result.delivered).toBe(2);
    expect(result.errors).toHaveLength(1);
  });

  it("differs from EventEmitter, where a throwing listener stops the rest", () => {
    const emitter = new EventEmitter();
    const called: string[] = [];
    emitter.on("placed", () => called.push("email"));
    emitter.on("placed", () => {
      called.push("analytics");
      throw new Error("analytics down");
    });
    emitter.on("placed", () => called.push("loyalty"));
    expect(() => emitter.emit("placed", order)).toThrow("analytics down");
    expect(called).toEqual(["email", "analytics"]);
  });

  it("lets a listener unsubscribe itself during notify", () => {
    const subject = new Subject<OrderPlaced>();
    let calls = 0;
    const stop = subject.subscribe(() => {
      calls += 1;
      stop();
    });
    subject.notify(order);
    subject.notify(order);
    expect(calls).toBe(1);
    expect(subject.size).toBe(0);
  });
});
