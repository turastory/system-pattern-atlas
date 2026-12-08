// The module the mutation-testing lab runs StrykerJS on (a constructed example): free shipping
// from 50,000 won, a lower fee for members, a coupon of at most 50 percent. cart.test.ts is the
// strong suite; with it every mutant dies except one equivalent mutant (qty <= 0 to qty < 0). The
// disable comment marks it ignored. It names a mutator, so Stryker also ignores the other
// EqualityOperator mutant on that line (<= to >), which the strong suite kills.
export interface Line {
  readonly price: number;
  readonly qty: number;
}

export const FREE_SHIPPING_MIN = 50_000;
export const SHIPPING_FEE = 3_000;
export const MEMBER_SHIPPING_FEE = 1_500;
export const MAX_COUPON_RATE = 0.5;

export function subtotal(lines: readonly Line[]): number {
  let sum = 0;
  for (const line of lines) {
    // Stryker disable next-line EqualityOperator: qty 0 adds 0 to the sum either way
    if (line.qty <= 0) continue;
    sum += line.price * line.qty;
  }
  return sum;
}

export function shippingFee(amount: number, isMember: boolean): number {
  if (amount >= FREE_SHIPPING_MIN) return 0;
  return isMember ? MEMBER_SHIPPING_FEE : SHIPPING_FEE;
}

export function applyCoupon(amount: number, rate: number): number {
  if (rate < 0 || rate > MAX_COUPON_RATE) {
    throw new RangeError(`coupon rate ${rate} is out of range`);
  }
  return Math.round(amount * (1 - rate));
}

export function total(lines: readonly Line[], isMember: boolean, couponRate = 0): number {
  const discounted = applyCoupon(subtotal(lines), couponRate);
  return discounted + shippingFee(discounted, isMember);
}
