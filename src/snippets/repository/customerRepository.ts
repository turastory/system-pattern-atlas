import type { DatabaseSync } from "node:sqlite";

export interface Customer {
  readonly id: number;
  readonly name: string;
  readonly email: string;
  readonly tier: "basic" | "gold";
}

export interface Order {
  readonly id: number;
  readonly customerId: number;
  readonly createdAt: number;
  readonly totalCents: number;
}

/** One row of the "recent orders" screen. */
export interface OrderSummary {
  readonly orderId: number;
  readonly customerName: string;
  readonly totalCents: number;
}

/** Customers as a collection. Domain code sees these methods, never SQL. */
export interface CustomerRepository {
  byId(id: number): Customer | undefined;
  byEmail(email: string): Customer | undefined;
  add(customer: Omit<Customer, "id">): Customer;
  save(customer: Customer): void;
}

export interface OrderRepository {
  add(order: Omit<Order, "id">): Order;
  /** Named for the screen that needs it: one query, not one per order. */
  recentWithCustomer(limit: number): OrderSummary[];
}

const DISCOUNT_PERCENT = { basic: 0, gold: 10 } as const;

/** Domain logic, written against the interfaces only. */
export function placeOrder(
  customers: CustomerRepository,
  orders: OrderRepository,
  input: { customerId: number; subtotalCents: number; at: number },
): Order {
  const customer = customers.byId(input.customerId);
  if (!customer) throw new Error(`no customer ${input.customerId}`);
  const percent = 100 - DISCOUNT_PERCENT[customer.tier];
  return orders.add({
    customerId: customer.id,
    createdAt: input.at,
    totalCents: Math.round((input.subtotalCents * percent) / 100),
  });
}

/* ---------- SQL implementation (node:sqlite) ---------- */

/** node:sqlite returns rows with a null prototype; domain code gets plain objects. */
const plain = <T>(row: unknown): T | undefined => (row ? ({ ...(row as object) } as T) : undefined);

const CUSTOMER = "SELECT id, name, email, tier FROM customers";

export class SqlCustomerRepository implements CustomerRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  byId(id: number): Customer | undefined {
    return plain<Customer>(this.db.prepare(`${CUSTOMER} WHERE id = ?`).get(id));
  }

  byEmail(email: string): Customer | undefined {
    return plain<Customer>(this.db.prepare(`${CUSTOMER} WHERE email = ?`).get(email));
  }

  add(customer: Omit<Customer, "id">): Customer {
    const result = this.db
      .prepare("INSERT INTO customers (name, email, tier) VALUES (?, ?, ?)")
      .run(customer.name, customer.email, customer.tier);
    return { id: Number(result.lastInsertRowid), ...customer };
  }

  save(customer: Customer): void {
    this.db
      .prepare("UPDATE customers SET name = ?, email = ?, tier = ? WHERE id = ?")
      .run(customer.name, customer.email, customer.tier, customer.id);
  }
}

export class SqlOrderRepository implements OrderRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  add(order: Omit<Order, "id">): Order {
    const result = this.db
      .prepare("INSERT INTO orders (customer_id, created_at, total_cents) VALUES (?, ?, ?)")
      .run(order.customerId, order.createdAt, order.totalCents);
    return { id: Number(result.lastInsertRowid), ...order };
  }

  recentWithCustomer(limit: number): OrderSummary[] {
    return this.db
      .prepare(
        `SELECT o.id AS orderId, c.name AS customerName, o.total_cents AS totalCents
         FROM orders o JOIN customers c ON c.id = o.customer_id
         ORDER BY o.created_at DESC LIMIT ?`,
      )
      .all(limit)
      .map((row) => plain<OrderSummary>(row) as OrderSummary);
  }
}

/* ---------- In-memory fake for tests ---------- */

export class MemoryCustomerRepository implements CustomerRepository {
  private readonly rows = new Map<number, Customer>();

  byId(id: number): Customer | undefined {
    return this.rows.get(id);
  }

  byEmail(email: string): Customer | undefined {
    return [...this.rows.values()].find((row) => row.email === email);
  }

  add(customer: Omit<Customer, "id">): Customer {
    // Same rule as the UNIQUE constraint in schema.sql.
    if (this.byEmail(customer.email)) throw new Error(`email taken: ${customer.email}`);
    const row = { id: this.rows.size + 1, ...customer };
    this.rows.set(row.id, row);
    return row;
  }

  save(customer: Customer): void {
    this.rows.set(customer.id, customer);
  }
}

export class MemoryOrderRepository implements OrderRepository {
  private readonly rows: Order[] = [];
  private readonly customers: CustomerRepository;

  constructor(customers: CustomerRepository) {
    this.customers = customers;
  }

  add(order: Omit<Order, "id">): Order {
    const row = { id: this.rows.length + 1, ...order };
    this.rows.push(row);
    return row;
  }

  recentWithCustomer(limit: number): OrderSummary[] {
    return this.rows
      .toSorted((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit)
      .map((order) => ({
        orderId: order.id,
        customerName: this.customers.byId(order.customerId)?.name ?? "?",
        totalCents: order.totalCents,
      }));
  }
}
