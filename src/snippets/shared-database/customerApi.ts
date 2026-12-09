import type { DatabaseSync } from "node:sqlite";

/**
 * Database per service: the customer service keeps its table private and answers other services
 * through an API. When the customer team renames a column or changes its type, it changes its
 * own SQL in the same release and the API keeps returning the same shape, so the order service's
 * code and queries stay as they are.
 */

/** What the customer service promises other services. */
export interface CustomerContact {
  readonly id: number;
  readonly email: string;
  readonly creditLimitCents: number;
}

export interface CustomerApi {
  contact(id: number): CustomerContact | undefined;
}

/** The customer service's own schema versions; only this file knows them. */
const CONTACT_SQL = {
  v1: "SELECT id, email, credit_limit AS cents FROM customers WHERE id = ?",
  v2: "SELECT id, email_address AS email, credit_limit AS cents FROM customers WHERE id = ?",
  v3: "SELECT id, email_address AS email, CAST(round(CAST(credit_limit AS REAL) * 100) AS INTEGER) AS cents FROM customers WHERE id = ?",
} as const;

export function createCustomerService(db: DatabaseSync) {
  db.exec(`CREATE TABLE customers (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL,
    credit_limit INTEGER NOT NULL -- cents
  )`);
  let schema: keyof typeof CONTACT_SQL = "v1";
  const api: CustomerApi = {
    contact(id) {
      const row = db.prepare(CONTACT_SQL[schema]).get(id);
      if (!row) return undefined;
      return { id: Number(row.id), email: String(row.email), creditLimitCents: Number(row.cents) };
    },
  };
  return {
    api,
    add(id: number, name: string, email: string, creditLimitCents: number) {
      db.prepare("INSERT INTO customers VALUES (?, ?, ?, ?)").run(
        id,
        name,
        email,
        creditLimitCents,
      );
    },
    /** Rename email to email_address; the API answers from the new column. */
    renameEmail() {
      db.exec("ALTER TABLE customers RENAME COLUMN email TO email_address");
      schema = "v2";
    },
    /** Keep the limit as a decimal string; the API still returns cents. */
    storeLimitAsDecimal() {
      db.exec(`BEGIN;
        CREATE TABLE customers_new (
          id INTEGER PRIMARY KEY, name TEXT NOT NULL, email_address TEXT NOT NULL,
          credit_limit TEXT NOT NULL
        );
        INSERT INTO customers_new
          SELECT id, name, email_address, printf('%.2f', credit_limit / 100.0) FROM customers;
        DROP TABLE customers;
        ALTER TABLE customers_new RENAME TO customers;
        COMMIT;`);
      schema = "v3";
    },
  };
}

/** The order service: its own database for orders, the customer API for everything else. */
export function createOrderService(db: DatabaseSync, customers: CustomerApi) {
  db.exec(`CREATE TABLE orders (
    id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, total_cents INTEGER NOT NULL
  )`);
  return {
    place(id: number, customerId: number, totalCents: number) {
      db.prepare("INSERT INTO orders VALUES (?, ?, ?)").run(id, customerId, totalCents);
    },
    receipt(orderId: number) {
      const order = db
        .prepare("SELECT id, customer_id, total_cents FROM orders WHERE id = ?")
        .get(orderId);
      if (!order) return undefined;
      const contact = customers.contact(Number(order.customer_id));
      return { id: Number(order.id), totalCents: Number(order.total_cents), email: contact?.email };
    },
    canSpend(customerId: number, cents: number): boolean {
      const contact = customers.contact(customerId);
      return contact !== undefined && contact.creditLimitCents >= cents;
    },
  };
}
