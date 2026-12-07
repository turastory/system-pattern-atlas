/**
 * A cart as a composite: products, gift cards and bundles all answer price(), weight() and
 * count(), so code that totals a cart never asks what it holds. Only Bundle has add(), so adding
 * to a product is a compile error rather than a run-time one (the safe side of the GoF trade-off
 * between safety and transparency). priceOf walks with an explicit stack, so a very deep cart
 * does not run out of call stack. The page's scenes count this cart.
 */

export interface Item {
  price(): number;
  weight(): number;
  count(): number;
  /** Children to walk; a leaf has none. */
  children(): readonly Item[];
}

export class Product implements Item {
  readonly name: string;
  readonly won: number;
  readonly grams: number;
  constructor(name: string, won: number, grams: number) {
    this.name = name;
    this.won = won;
    this.grams = grams;
  }
  price(): number {
    return this.won;
  }
  weight(): number {
    return this.grams;
  }
  count(): number {
    return 1;
  }
  children(): readonly Item[] {
    return [];
  }
}

/** A leaf with a face value and no weight. Adding it changed no other class. */
export class GiftCard implements Item {
  readonly name: string;
  readonly amount: number;
  constructor(name: string, amount: number) {
    this.name = name;
    this.amount = amount;
  }
  price(): number {
    return this.amount;
  }
  weight(): number {
    return 0;
  }
  count(): number {
    return 1;
  }
  children(): readonly Item[] {
    return [];
  }
}

/** Holds items, leaves or other bundles, and takes offPercent off their total price. */
export class Bundle implements Item {
  readonly name: string;
  readonly offPercent: number;
  private readonly items: Item[] = [];
  constructor(name: string, offPercent = 0) {
    this.name = name;
    this.offPercent = offPercent;
  }
  add(...items: Item[]): this {
    this.items.push(...items);
    return this;
  }
  price(): number {
    const total = this.items.reduce((sum, item) => sum + item.price(), 0);
    return Math.floor((total * (100 - this.offPercent)) / 100);
  }
  weight(): number {
    return this.items.reduce((sum, item) => sum + item.weight(), 0);
  }
  count(): number {
    return this.items.reduce((sum, item) => sum + item.count(), 0);
  }
  children(): readonly Item[] {
    return this.items;
  }
}

/**
 * Sum of leaf prices with an explicit stack: the call depth stays at one however deep the cart
 * is. Bundle discounts are left out; use it for trees too deep for price().
 */
export function leafTotal(root: Item): number {
  let total = 0;
  const stack: Item[] = [root];
  while (stack.length > 0) {
    const item = stack.pop()!;
    const children = item.children();
    if (children.length === 0) total += item.price();
    else stack.push(...children);
  }
  return total;
}
