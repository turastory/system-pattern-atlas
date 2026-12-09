import { describe, expect, it } from "vitest";

import {
  canIDeploy,
  renameSteps,
  type ConsumerContract,
  type ProviderVersion,
} from "@/snippets/distributed-monolith/contract";

const payment: ProviderVersion = {
  service: "payment",
  version: "41",
  fields: ["orderId", "status", "amount"],
};
const orderReads: ConsumerContract = { consumer: "order", version: "88", reads: ["status"] };
const notifyReads: ConsumerContract = {
  consumer: "notify",
  version: "12",
  reads: ["orderId", "amount"],
};

describe("canIDeploy", () => {
  it("lets a provider ship alone when every running consumer still finds its fields", () => {
    const added = { ...payment, version: "42", fields: [...payment.fields, "currency"] };
    expect(canIDeploy(added, [orderReads, notifyReads])).toEqual({
      isDeployable: true,
      broken: [],
    });
  });

  it("blocks a rename that drops a field a running consumer reads", () => {
    const renamed = { ...payment, version: "42", fields: ["orderId", "status", "amountMinor"] };
    expect(canIDeploy(renamed, [orderReads, notifyReads])).toEqual({
      isDeployable: false,
      broken: [{ consumer: "notify", missing: ["amount"] }],
    });
  });
});

describe("renameSteps", () => {
  it("ships the rename as expand, move the reader, contract, each deployable alone", () => {
    const { expand, contract } = renameSteps(payment, "amount", "amountMinor");
    expect(expand.fields).toEqual(["orderId", "status", "amount", "amountMinor"]);
    expect(canIDeploy(expand, [orderReads, notifyReads]).isDeployable).toBe(true);
    // The old field can go only after notify reads the new one.
    expect(canIDeploy(contract, [orderReads, notifyReads]).isDeployable).toBe(false);
    const notifyMoved = { ...notifyReads, version: "13", reads: ["orderId", "amountMinor"] };
    expect(canIDeploy(contract, [orderReads, notifyMoved]).isDeployable).toBe(true);
  });
});
