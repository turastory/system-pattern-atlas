import { describe, expect, it } from "vitest";

import { Customer, invoiceHeader, labelLines, Order } from "@/snippets/law-of-demeter/order";

const home = { street: "1 Main St", city: "Seoul", zip: "04524", country: "KR" };
const office = { street: "9 Harbor Rd", city: "Busan", zip: "48058", country: "KR" };
const order = new Order("o-1", new Customer("Kim", home, office));

describe("law-of-demeter order", () => {
  it("prints the label from the shipping address", () => {
    expect(labelLines(order)).toEqual(["Kim", "1 Main St", "04524 Seoul"]);
  });

  it("bills the billing address", () => {
    expect(invoiceHeader(order)).toBe("Kim, 9 Harbor Rd, Busan, KR");
  });

  it("gives the same answers when both addresses are one", () => {
    const one = new Order("o-2", new Customer("Lee", home, home));
    expect(labelLines(one)).toEqual(["Lee", "1 Main St", "04524 Seoul"]);
    expect(invoiceHeader(one)).toBe("Lee, 1 Main St, Seoul, KR");
  });
});
