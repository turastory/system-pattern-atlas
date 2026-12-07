/**
 * CQRS for orders: commands change the write model and record an OrderPlaced event in the
 * same step; a projector applies the events, in position order, to a read model shaped for
 * the "my orders" page. Reads go to the read model only. In memory so it runs anywhere;
 * read-model.sql is the same read side in PostgreSQL.
 */

export interface OrderLine {
  readonly productId: number;
  readonly productName: string;
  readonly quantity: number;
  readonly unitPrice: number;
}

export interface OrderPlaced {
  /** Position in the event log, from 1. */
  readonly position: number;
  readonly orderId: number;
  readonly customerId: number;
  readonly placedAt: number;
  readonly lines: readonly OrderLine[];
}

/** Write side: normalized orders and the event log, changed together. */
export class WriteModel {
  private readonly orders = new Map<number, { customerId: number; placedAt: number }>();
  private readonly lines = new Map<number, readonly OrderLine[]>();
  private readonly log: OrderPlaced[] = [];

  /** The command. Returns the order id and the position of its event. */
  placeOrder(
    customerId: number,
    lines: readonly OrderLine[],
    placedAt: number = Date.now(),
  ): { readonly orderId: number; readonly position: number } {
    if (lines.length === 0) throw new Error("an order needs at least one line");
    const orderId = this.orders.size + 1;
    this.orders.set(orderId, { customerId, placedAt });
    this.lines.set(orderId, lines);
    const position = this.log.length + 1;
    this.log.push({ position, orderId, customerId, placedAt, lines });
    return { orderId, position };
  }

  /** Up to `limit` events after `position`. */
  eventsAfter(position: number, limit: number): readonly OrderPlaced[] {
    return this.log.slice(position, position + limit);
  }

  get lastPosition(): number {
    return this.log.length;
  }
}

export interface OrderSummary {
  readonly orderId: number;
  readonly customerId: number;
  readonly placedAt: number;
  readonly itemCount: number;
  readonly total: number;
  readonly productNames: string;
}

/** Read side: one denormalized row per order and the projection's checkpoint. */
export class ReadModel {
  private readonly rows = new Map<number, OrderSummary>();
  checkpoint = 0;

  apply(event: OrderPlaced): void {
    if (this.rows.has(event.orderId)) return; // a repeated event changes nothing
    this.rows.set(event.orderId, {
      orderId: event.orderId,
      customerId: event.customerId,
      placedAt: event.placedAt,
      itemCount: event.lines.reduce((sum, line) => sum + line.quantity, 0),
      total: event.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0),
      productNames: event.lines
        .map((line) => line.productName)
        .toSorted()
        .join(", "),
    });
  }

  /** The query: no joins, no domain logic. */
  myOrders(customerId: number, limit = 20): readonly OrderSummary[] {
    return [...this.rows.values()]
      .filter((row) => row.customerId === customerId)
      .toSorted((a, b) => b.placedAt - a.placedAt)
      .slice(0, limit);
  }

  has(orderId: number): boolean {
    return this.rows.has(orderId);
  }

  get size(): number {
    return this.rows.size;
  }

  reset(): void {
    this.rows.clear();
    this.checkpoint = 0;
  }
}

/** Applies up to `batch` events after the checkpoint and returns the new checkpoint. */
export function project(write: WriteModel, read: ReadModel, batch: number): number {
  for (const event of write.eventsAfter(read.checkpoint, batch)) {
    read.apply(event);
    read.checkpoint = event.position;
  }
  return read.checkpoint;
}

/** The command and the projection in one step: reads see the order at once. */
export function placeOrderInline(
  write: WriteModel,
  read: ReadModel,
  customerId: number,
  lines: readonly OrderLine[],
  placedAt?: number,
) {
  const placed = write.placeOrder(customerId, lines, placedAt);
  project(write, read, Number.MAX_SAFE_INTEGER);
  return placed;
}

/** Empties the read model and projects every event again. Returns the number of batches. */
export function rebuild(write: WriteModel, read: ReadModel, batch: number): number {
  read.reset();
  let batches = 0;
  while (read.checkpoint < write.lastPosition) {
    project(write, read, batch);
    batches++;
  }
  return batches;
}

/**
 * Read your own write: wait until the projection has passed the command's position.
 * Resolves false when `timeoutMs` runs out first; the caller then reads stale data knowingly.
 */
export async function waitForPosition(
  read: ReadModel,
  position: number,
  { timeoutMs = 1_000, pollMs = 5 }: { readonly timeoutMs?: number; readonly pollMs?: number } = {},
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (read.checkpoint < position) {
    if (Date.now() >= deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
  return true;
}
