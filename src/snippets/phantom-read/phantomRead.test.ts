import { describe, expect, it } from "vitest";

import { dailyReport, settleDay, type SqlClient } from "@/snippets/phantom-read/phantomRead";

const DAY = { from: "2026-12-01 00:00", to: "2026-12-02 00:00" };

interface Order {
  id: number;
  amount: number;
  settled: boolean;
}

/**
 * Orders of one day and a client that answers the snippet's statements. `between` runs after
 * each SELECT, so a test can add an order committed by someone else at that point. The fake has
 * no snapshots or locks; it checks which statements the snippet sends and what it writes.
 */
function fakeDb(between: (orders: Order[]) => void = () => {}) {
  const orders: Order[] = [
    { id: 1, amount: 100, settled: false },
    { id: 2, amount: 250, settled: false },
  ];
  const log: string[] = [];
  const client: SqlClient = {
    query: async <Row>(text: string, values: readonly unknown[] = []) => {
      log.push(text.split(" ").slice(0, 2).join(" "));
      let rows: unknown[] = [];
      if (text.startsWith("SELECT count(*)")) {
        rows = [{ count: orders.length, total: orders.reduce((sum, o) => sum + o.amount, 0) }];
      } else if (text.startsWith("SELECT id, amount FROM orders") && text.includes("NOT settled")) {
        rows = orders.filter((o) => !o.settled).map(({ id, amount }) => ({ id, amount }));
      } else if (text.startsWith("SELECT id, amount")) {
        rows = [...orders].sort((a, b) => b.amount - a.amount).slice(0, 3);
        rows = rows.map((o) => ({ id: (o as Order).id, amount: (o as Order).amount }));
      } else if (text.startsWith("UPDATE orders SET settled")) {
        const ids = values[0] as number[];
        for (const order of orders) if (ids.includes(order.id)) order.settled = true;
        return { rows: [], rowCount: ids.length };
      }
      if (text.startsWith("SELECT")) between(orders);
      return { rows: rows as Row[], rowCount: rows.length };
    },
  };
  return { client, log, orders };
}

const lateOrder = (orders: Order[]) => {
  if (!orders.some((o) => o.id === 4)) orders.push({ id: 4, amount: 120, settled: false });
};

describe("dailyReport", () => {
  it("runs every range query in one REPEATABLE READ READ ONLY transaction", async () => {
    const { client, log } = fakeDb();
    await expect(dailyReport(client, DAY)).resolves.toEqual({
      count: 2,
      total: 350,
      largest: [
        { id: 2, amount: 250 },
        { id: 1, amount: 100 },
      ],
    });
    expect(log).toEqual(["BEGIN ISOLATION", "SELECT count(*)::int", "SELECT id,", "COMMIT"]);
  });

  it("rolls back when a query fails", async () => {
    const { client, log } = fakeDb(() => {
      throw new Error("boom");
    });
    await expect(dailyReport(client, DAY)).rejects.toThrow("boom");
    expect(log.at(-1)).toBe("ROLLBACK");
  });
});

describe("settleDay", () => {
  it("settles exactly the orders it summed, not one inserted after the read", async () => {
    const { client, log, orders } = fakeDb(lateOrder);
    await expect(settleDay(client, DAY)).resolves.toEqual({ ids: [1, 2], total: 350 });
    expect(orders.find((o) => o.id === 4)).toMatchObject({ settled: false });
    expect(log).toEqual(["BEGIN ISOLATION", "SELECT id,", "UPDATE orders", "COMMIT"]);
  });

  it("picks the late order up on the next run", async () => {
    const { client, orders } = fakeDb(lateOrder);
    await settleDay(client, DAY);
    await expect(settleDay(client, DAY)).resolves.toEqual({ ids: [4], total: 120 });
    expect(orders.every((o) => o.settled)).toBe(true);
  });

  it("skips the UPDATE when there is nothing to settle", async () => {
    const { client, log, orders } = fakeDb();
    for (const order of orders) order.settled = true;
    await expect(settleDay(client, DAY)).resolves.toEqual({ ids: [], total: 0 });
    expect(log).not.toContain("UPDATE orders");
  });
});
