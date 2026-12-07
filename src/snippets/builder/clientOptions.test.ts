import { describe, expect, it } from "vitest";

import { createClient, DEFAULTS } from "@/snippets/builder/clientOptions";

describe("client options object", () => {
  it("fills the defaults for keys the caller left out", () => {
    expect(createClient({ baseUrl: "https://tax.internal" })).toEqual({
      baseUrl: "https://tax.internal",
      ...DEFAULTS,
      certFile: "",
      keyFile: "",
    });
  });

  it("keeps an explicit 0 and treats undefined as unset", () => {
    expect(createClient({ baseUrl: "https://payments.internal", retries: 0 }).retries).toBe(0);
    const fromConfig: number | undefined = undefined;
    const options = { baseUrl: "https://payments.internal", retries: fromConfig };
    // The site's tsconfig has no exactOptionalPropertyTypes, so this compiles; `??` still
    // gives the default where a spread would have copied undefined.
    expect(createClient(options).retries).toBe(DEFAULTS.retries);
  });

  it("rejects an invalid combination before any client exists", () => {
    expect(() =>
      createClient({ baseUrl: "https://billing.internal", certFile: "/etc/billing/client.crt" }),
    ).toThrow("cert file and key file go together");
    expect(() => createClient({ baseUrl: "https://x.internal", retries: -1 })).toThrow("retries");
    expect(() => createClient({ baseUrl: "" })).toThrow("base URL");
  });

  it("hands out a frozen client", () => {
    const client = createClient({ baseUrl: "https://x.internal" });
    expect(Object.isFrozen(client)).toBe(true);
  });
});
