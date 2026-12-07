import { describe, expect, it } from "vitest";

import {
  checkoutFlow,
  checkoutFlowFromGlobal,
  createFlagStore,
  defaultFlagStore,
  sharedAfterAwait,
  sharedOnce,
} from "@/snippets/singleton/sharedInstance";

describe("shared instances", () => {
  it("leaks a flag set on the module singleton into every later caller", () => {
    expect(checkoutFlowFromGlobal()).toBe("classic");
    defaultFlagStore().enable("new-checkout");
    expect(checkoutFlowFromGlobal()).toBe("new");
    // Any later test in this file now sees "new" too; nothing resets the module.
    expect(defaultFlagStore()).toBe(defaultFlagStore());
  });

  it("keeps injected stores apart", () => {
    const enabled = createFlagStore();
    enabled.enable("new-checkout");
    expect(checkoutFlow(enabled)).toBe("new");
    expect(checkoutFlow(createFlagStore())).toBe("classic");
  });

  it("creates an async instance once when the promise is cached", async () => {
    let created = 0;
    const create = async () => {
      created += 1;
      await Promise.resolve();
      return { id: created };
    };
    const once = sharedOnce(create);
    const [a, b] = await Promise.all([once(), once()]);
    expect(created).toBe(1);
    expect(a).toBe(b);

    created = 0;
    const racy = sharedAfterAwait(create);
    const [c, d] = await Promise.all([racy(), racy()]);
    expect(created).toBe(2);
    expect(c).not.toBe(d);
  });
});
