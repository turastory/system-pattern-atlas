/*
 * A facade for placing an order. Four subsystems each have their own API; the facade gives
 * clients one method, keeps the order of the calls (reserve, quote, charge, ship) and undoes the
 * earlier steps when a later one fails. Clients can still use a subsystem directly when they need
 * something the facade doesn't offer.
 */

export interface Inventory {
  reserve(sku: string, qty: number): string; // returns a hold ID
  release(holdId: string): void;
  weightGrams(sku: string, qty: number): number;
}

export interface Pricing {
  quote(sku: string, qty: number, coupon?: string): number; // cents
}

export interface Payment {
  charge(customer: string, cents: number): string; // returns a payment ID
  refund(paymentId: string): void;
}

export interface Shipping {
  book(parcel: { holdId: string; address: string; weightGrams: number }): string; // tracking ID
}

export interface OrderRequest {
  readonly customer: string;
  readonly sku: string;
  readonly qty: number;
  readonly coupon?: string;
  readonly address: string;
}

export interface PlacedOrder {
  readonly trackingId: string;
  readonly paymentId: string;
  readonly cents: number;
}

export class OrderFacade {
  private readonly inventory: Inventory;
  private readonly pricing: Pricing;
  private readonly payment: Payment;
  private readonly shipping: Shipping;

  constructor(subsystems: {
    inventory: Inventory;
    pricing: Pricing;
    payment: Payment;
    shipping: Shipping;
  }) {
    this.inventory = subsystems.inventory;
    this.pricing = subsystems.pricing;
    this.payment = subsystems.payment;
    this.shipping = subsystems.shipping;
  }

  /** The one method clients call. A failure leaves no hold and no charge behind. */
  placeOrder(request: OrderRequest): PlacedOrder {
    const { customer, sku, qty, coupon, address } = request;
    const holdId = this.inventory.reserve(sku, qty);
    let paymentId: string | undefined;
    try {
      const cents = this.pricing.quote(sku, qty, coupon);
      paymentId = this.payment.charge(customer, cents);
      const weightGrams = this.inventory.weightGrams(sku, qty);
      const trackingId = this.shipping.book({ holdId, address, weightGrams });
      return { trackingId, paymentId, cents };
    } catch (error) {
      if (paymentId) this.payment.refund(paymentId);
      this.inventory.release(holdId);
      throw error;
    }
  }
}
