/**
 * Two bounded contexts that both deal with "the customer", each with its own model, and the
 * translation at their boundary. Billing and shipping never import each other's types; both read
 * only the event the customers context publishes.
 */

/** Published by the customers context when someone signs up. */
export interface CustomerRegistered {
  readonly customerId: string;
  readonly fullName: string;
  readonly email: string;
  readonly phone: string;
  readonly address: PostalAddress;
}

export interface PostalAddress {
  readonly line1: string;
  readonly city: string;
  readonly postalCode: string;
  readonly country: string;
}

/** Billing: who pays, under which terms, and where the invoice goes. */
export interface BillingAccount {
  readonly accountId: string;
  readonly legalName: string;
  readonly billingAddress: PostalAddress;
  readonly taxId: string;
  readonly paymentTerms: "net30" | "prepaid";
  readonly creditLimit: number;
  readonly invoiceEmail: string;
}

/** Shipping: who receives the parcel, at which addresses, and how to reach them. */
export interface Recipient {
  readonly customerId: string;
  readonly name: string;
  readonly phone: string;
  readonly deliveryAddresses: readonly PostalAddress[];
  readonly deliveryNotes: string;
}

/** Billing's translation of the event: a new account starts prepaid with no credit. */
export function toBillingAccount(event: CustomerRegistered): BillingAccount {
  return {
    accountId: event.customerId,
    legalName: event.fullName,
    billingAddress: { ...event.address },
    taxId: "",
    paymentTerms: "prepaid",
    creditLimit: 0,
    invoiceEmail: event.email,
  };
}

/** Shipping's translation of the event: the sign-up address is the first delivery address. */
export function toRecipient(event: CustomerRegistered): Recipient {
  return {
    customerId: event.customerId,
    name: event.fullName,
    phone: event.phone,
    deliveryAddresses: [{ ...event.address }],
    deliveryNotes: "",
  };
}

/** Billing's rule: an invoice may go out only on credit terms and within the limit. */
export function canInvoice(account: BillingAccount, openBalance: number, amount: number): boolean {
  return account.paymentTerms === "net30" && openBalance + amount <= account.creditLimit;
}

/** Shipping's rule: a parcel goes to one of the recipient's delivery addresses. */
export function addShippingAddress(recipient: Recipient, address: PostalAddress): Recipient {
  return { ...recipient, deliveryAddresses: [...recipient.deliveryAddresses, address] };
}
