/**
 * Catalog requests as command objects. A command keeps its arguments and the state it needs to
 * undo itself; the catalog it runs on is passed in, so the same command can go through an undo
 * history in the admin UI or be written to a job queue as JSON and run by a worker.
 */

export interface Product {
  name: string;
  priceCents: number;
  stock: number;
}

/** The receiver: it knows how to change products. */
export class Catalog {
  private readonly items = new Map<string, Product>();

  add(sku: string, product: Product): void {
    this.items.set(sku, { ...product });
  }

  get(sku: string): Product {
    const product = this.items.get(sku);
    if (!product) throw new Error(`unknown sku ${sku}`);
    return { ...product };
  }

  snapshot(): Record<string, Product> {
    return Object.fromEntries([...this.items].map(([sku, product]) => [sku, { ...product }]));
  }

  setPrice(sku: string, cents: number): void {
    this.items.set(sku, { ...this.get(sku), priceCents: cents });
  }

  adjustStock(sku: string, delta: number): void {
    const product = this.get(sku);
    if (product.stock + delta < 0) throw new Error("stock would go below zero");
    this.items.set(sku, { ...product, stock: product.stock + delta });
  }

  /** Lowers the price by `percent`, rounding down to a cent. */
  applyDiscount(sku: string, percent: number): void {
    const product = this.get(sku);
    this.setPrice(sku, Math.floor((product.priceCents * (100 - percent)) / 100));
  }
}

export interface Command {
  /** The name written into queued messages. */
  readonly type: string;
  /** The arguments written into queued messages. */
  args(): Record<string, string | number>;
  execute(catalog: Catalog): void;
  undo(catalog: Catalog): void;
}

export class SetPrice implements Command {
  readonly type = "set-price";
  private old = 0;
  constructor(
    readonly sku: string,
    readonly cents: number,
  ) {}
  args() {
    return { sku: this.sku, cents: this.cents };
  }
  execute(catalog: Catalog) {
    this.old = catalog.get(this.sku).priceCents;
    catalog.setPrice(this.sku, this.cents);
  }
  undo(catalog: Catalog) {
    catalog.setPrice(this.sku, this.old);
  }
}

export class AdjustStock implements Command {
  readonly type = "adjust-stock";
  constructor(
    readonly sku: string,
    readonly delta: number,
  ) {}
  args() {
    return { sku: this.sku, delta: this.delta };
  }
  execute(catalog: Catalog) {
    catalog.adjustStock(this.sku, this.delta);
  }
  undo(catalog: Catalog) {
    catalog.adjustStock(this.sku, -this.delta);
  }
}

/**
 * Keeps the price it replaced: undoing by arithmetic (price * 100 / (100 - percent)) loses a cent
 * or two to rounding on most prices.
 */
export class ApplyDiscount implements Command {
  readonly type = "apply-discount";
  private old = 0;
  constructor(
    readonly sku: string,
    readonly percent: number,
  ) {}
  args() {
    return { sku: this.sku, percent: this.percent };
  }
  execute(catalog: Catalog) {
    this.old = catalog.get(this.sku).priceCents;
    catalog.applyDiscount(this.sku, this.percent);
  }
  undo(catalog: Catalog) {
    catalog.setPrice(this.sku, this.old);
  }
}

/** Executed commands: undo walks back calling undo, redo walks forward calling execute again. */
export class History {
  private readonly done: Command[] = [];
  private readonly undone: Command[] = [];
  constructor(private readonly catalog: Catalog) {}

  do(command: Command): void {
    command.execute(this.catalog);
    this.done.push(command);
    this.undone.length = 0;
  }

  undo(): boolean {
    const command = this.done.pop();
    if (!command) return false;
    command.undo(this.catalog);
    this.undone.push(command);
    return true;
  }

  redo(): boolean {
    const command = this.undone.pop();
    if (!command) return false;
    command.execute(this.catalog);
    this.done.push(command);
    return true;
  }
}

/** Every command type a message can name. Adding a command adds one line here. */
const REGISTRY: Record<string, (args: Record<string, unknown>) => Command> = {
  "set-price": (a) => new SetPrice(String(a.sku), Number(a.cents)),
  "adjust-stock": (a) => new AdjustStock(String(a.sku), Number(a.delta)),
  "apply-discount": (a) => new ApplyDiscount(String(a.sku), Number(a.percent)),
};

/** A queued command: its type, an id the worker uses to skip a redelivery, and its arguments. */
export interface CommandMessage {
  type: string;
  id: string;
  args: Record<string, unknown>;
}

export function encode(id: string, command: Command): string {
  return JSON.stringify({ type: command.type, id, args: command.args() });
}

export function decode(raw: string): { id: string; command: Command } {
  const message = JSON.parse(raw) as CommandMessage;
  const build = REGISTRY[message.type];
  if (!build) throw new Error(`unknown command ${message.type}`);
  return { id: message.id, command: build(message.args) };
}

/**
 * Runs queued messages. A broker delivers a message again when its acknowledgement is lost, so
 * the worker records the ids it executed and skips a message it has already run.
 */
export class Worker {
  private readonly seen = new Set<string>();
  executed = 0;
  constructor(private readonly catalog: Catalog) {}

  handle(raw: string): void {
    const { id, command } = decode(raw);
    if (this.seen.has(id)) return;
    command.execute(this.catalog);
    this.seen.add(id);
    this.executed += 1;
  }
}
