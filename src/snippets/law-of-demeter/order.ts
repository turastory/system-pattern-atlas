// Law of Demeter: a client calls methods of the order it was given and nothing past it. The order
// asks its customer, and the customer reads its own addresses. Method names say what the caller
// uses the value for (ship* or bill*), so splitting one address into shipping and billing changed
// Customer only; labelLines and invoiceHeader stayed the same. The cost is the forwarding methods
// on Order and Customer.

/** A postal address (a value with no behaviour). */
export interface Address {
  readonly street: string;
  readonly city: string;
  readonly zip: string;
  readonly country: string;
}

export class Customer {
  constructor(
    private readonly name: string,
    private readonly shipping: Address,
    private readonly billing: Address,
  ) {}

  fullName(): string {
    return this.name;
  }
  shipStreet(): string {
    return this.shipping.street;
  }
  shipCity(): string {
    return this.shipping.city;
  }
  shipZip(): string {
    return this.shipping.zip;
  }
  billStreet(): string {
    return this.billing.street;
  }
  billCity(): string {
    return this.billing.city;
  }
  billCountry(): string {
    return this.billing.country;
  }
}

export class Order {
  constructor(
    readonly id: string,
    private readonly customer: Customer,
  ) {}

  customerName(): string {
    return this.customer.fullName();
  }
  shipStreet(): string {
    return this.customer.shipStreet();
  }
  shipCity(): string {
    return this.customer.shipCity();
  }
  shipZip(): string {
    return this.customer.shipZip();
  }
  billStreet(): string {
    return this.customer.billStreet();
  }
  billCity(): string {
    return this.customer.billCity();
  }
  billCountry(): string {
    return this.customer.billCountry();
  }
}

/** The lines printed on the parcel. Talks to the order only. */
export function labelLines(order: Order): string[] {
  return [order.customerName(), order.shipStreet(), `${order.shipZip()} ${order.shipCity()}`];
}

/** The bill-to line of an invoice. Talks to the order only. */
export function invoiceHeader(order: Order): string {
  return [order.customerName(), order.billStreet(), order.billCity(), order.billCountry()].join(
    ", ",
  );
}
