import { describe, expect, it } from "vitest";

import {
  AcmeGateway,
  placeOrder,
  ZetaGateway,
  type AcmeClient,
  type PaymentGateway,
  type ZetaApi,
} from "@/snippets/adapter/paymentGateway";

function fakeAcme(status: "succeeded" | "failed" = "succeeded") {
  const calls: string[] = [];
  const client: AcmeClient = {
    createPayment: async (req) => {
      calls.push(`create ${req.reference} ${req.amountCents} ${req.currency}`);
      return { id: "pay_1", status };
    },
    refundPayment: async (id, cents) => {
      calls.push(`refund ${id} ${cents}`);
    },
  };
  return { client, calls };
}

function fakeZeta() {
  const calls: string[] = [];
  const api: ZetaApi = {
    authorize: async (money, key) => {
      calls.push(`authorize ${money.minor} ${money.currency} ${key}`);
      return "auth_1";
    },
    capture: async (id) => {
      calls.push(`capture ${id}`);
      return "ch_1";
    },
    reverse: async (ref, money) => {
      calls.push(`reverse ${ref} ${money.minor}`);
    },
  };
  return { api, calls };
}

describe("payment gateway adapters", () => {
  it("runs the same checkout code on either SDK", async () => {
    const acme = fakeAcme();
    const zeta = fakeZeta();
    const gateways: PaymentGateway[] = [new AcmeGateway(acme.client), new ZetaGateway(zeta.api)];
    const ids = await Promise.all(gateways.map((gateway) => placeOrder(gateway, "o-1", 1999)));
    expect(ids).toEqual(["pay_1", "ch_1"]);
    expect(acme.calls).toEqual(["create order-o-1 1999 USD"]);
    expect(zeta.calls).toEqual(["authorize 1999 USD order-o-1", "capture auth_1"]);
  });

  it("maps refunds onto each SDK's call", async () => {
    const acme = fakeAcme();
    const zeta = fakeZeta();
    await new AcmeGateway(acme.client).refund("pay_1", 500);
    await new ZetaGateway(zeta.api).refund("ch_1", 500);
    expect(acme.calls).toEqual(["refund pay_1 500"]);
    expect(zeta.calls).toEqual(["reverse ch_1 500"]);
  });

  it("turns an SDK status into the gateway's failure", async () => {
    await expect(
      placeOrder(new AcmeGateway(fakeAcme("failed").client), "o-2", 100),
    ).rejects.toThrow("payment failed");
  });
});
