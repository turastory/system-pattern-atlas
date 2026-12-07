import { describe, expect, it } from "vitest";

import {
  addShippingAddress,
  canInvoice,
  toBillingAccount,
  toRecipient,
  type CustomerRegistered,
} from "@/snippets/bounded-context/contexts";

const signedUp: CustomerRegistered = {
  customerId: "c-42",
  fullName: "Kim Minji",
  email: "minji@example.com",
  phone: "+82-10-0000-0000",
  address: { line1: "1 Teheran-ro", city: "Seoul", postalCode: "06236", country: "KR" },
};

describe("bounded contexts", () => {
  it("translates one event into each context's own model", () => {
    const account = toBillingAccount(signedUp);
    const recipient = toRecipient(signedUp);
    expect(account).toMatchObject({ accountId: "c-42", legalName: "Kim Minji" });
    expect(recipient).toMatchObject({ customerId: "c-42", name: "Kim Minji" });
    expect(account.billingAddress).toEqual(signedUp.address);
    expect(recipient.deliveryAddresses).toEqual([signedUp.address]);
    // Neither model carries the other's fields.
    expect(Object.keys(account)).not.toContain("deliveryNotes");
    expect(Object.keys(recipient)).not.toContain("creditLimit");
  });

  it("copies the address, so a change in one context stays there", () => {
    const account = toBillingAccount(signedUp);
    const recipient = addShippingAddress(toRecipient(signedUp), {
      line1: "2 Pangyo-ro",
      city: "Seongnam",
      postalCode: "13494",
      country: "KR",
    });
    expect(recipient.deliveryAddresses).toHaveLength(2);
    expect(account.billingAddress).toEqual(signedUp.address);
    expect(account.billingAddress).not.toBe(signedUp.address);
  });

  it("keeps each context's rules on its own model", () => {
    const account = toBillingAccount(signedUp);
    expect(canInvoice(account, 0, 1000)).toBe(false);
    expect(canInvoice({ ...account, paymentTerms: "net30", creditLimit: 5000 }, 4500, 400)).toBe(
      true,
    );
    expect(canInvoice({ ...account, paymentTerms: "net30", creditLimit: 5000 }, 4500, 600)).toBe(
      false,
    );
  });
});
