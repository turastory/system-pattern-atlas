import { DatabaseSync } from "node:sqlite";

import { describe, expect, it } from "vitest";

import {
  MemoryCustomerRepository,
  MemoryOrderRepository,
  placeOrder,
  SqlCustomerRepository,
  SqlOrderRepository,
  type CustomerRepository,
  type OrderRepository,
} from "@/snippets/repository/customerRepository";
import schema from "@/snippets/repository/schema.sql?raw";

/** Opens SQLite with the page's schema and counts the statements the repositories prepare. */
function sqlite() {
  const db = new DatabaseSync(":memory:");
  db.exec(schema);
  const log: string[] = [];
  const prepare = db.prepare.bind(db);
  db.prepare = (sql: string) => {
    log.push(sql);
    return prepare(sql);
  };
  return { db, log };
}

const implementations: [string, () => [CustomerRepository, OrderRepository]][] = [
  [
    "in memory",
    () => {
      const customers = new MemoryCustomerRepository();
      return [customers, new MemoryOrderRepository(customers)];
    },
  ],
  [
    "SQLite",
    () => {
      const { db } = sqlite();
      return [new SqlCustomerRepository(db), new SqlOrderRepository(db)];
    },
  ],
];

describe.each(implementations)("repositories (%s)", (_name, make) => {
  it("runs the same domain rule on either implementation", () => {
    const [customers, orders] = make();
    const bo = customers.add({ name: "Bo", email: "bo@example.com", tier: "gold" });
    const order = placeOrder(customers, orders, {
      customerId: bo.id,
      subtotalCents: 10_000,
      at: 1,
    });
    expect(order.totalCents).toBe(9_000);
    expect(() =>
      placeOrder(customers, orders, { customerId: 99, subtotalCents: 1, at: 2 }),
    ).toThrow("no customer 99");
  });

  it("finds by email, saves changes and refuses a taken email", () => {
    const [customers] = make();
    const ann = customers.add({ name: "Ann", email: "ann@example.com", tier: "basic" });
    customers.save({ ...ann, email: "ann@new.example.com" });
    expect(customers.byEmail("ann@new.example.com")).toEqual({
      ...ann,
      email: "ann@new.example.com",
    });
    expect(() =>
      customers.add({ name: "X", email: "ann@new.example.com", tier: "basic" }),
    ).toThrow();
  });

  it("lists the newest orders with their customer's name", () => {
    const [customers, orders] = make();
    const cy = customers.add({ name: "Cy", email: "cy@example.com", tier: "basic" });
    const di = customers.add({ name: "Di", email: "di@example.com", tier: "basic" });
    orders.add({ customerId: cy.id, createdAt: 10, totalCents: 100 });
    orders.add({ customerId: di.id, createdAt: 30, totalCents: 300 });
    orders.add({ customerId: cy.id, createdAt: 20, totalCents: 200 });
    expect(orders.recentWithCustomer(2)).toEqual([
      { orderId: 2, customerName: "Di", totalCents: 300 },
      { orderId: 3, customerName: "Cy", totalCents: 200 },
    ]);
  });
});

describe("SqlOrderRepository", () => {
  it("reads a page of orders and customers with one statement", () => {
    const { db, log } = sqlite();
    const customers = new SqlCustomerRepository(db);
    const orders = new SqlOrderRepository(db);
    for (let i = 1; i <= 20; i++) {
      const customer = customers.add({ name: `c${i}`, email: `c${i}@example.com`, tier: "basic" });
      orders.add({ customerId: customer.id, createdAt: i, totalCents: i });
    }
    log.length = 0;
    expect(orders.recentWithCustomer(10)).toHaveLength(10);
    expect(log).toHaveLength(1);
  });
});
