import { describe, expect, it } from "vitest";

import {
  fencedWrite,
  MemoryCasStore,
  TokenIssuer,
  type CasStore,
  type Fenced,
} from "@/snippets/fencing-token/fencingToken";

describe("fencing-token issuer", () => {
  it("grants a larger token after the lease and uses up a number on a refusal", () => {
    const issuer = new TokenIssuer(2000);
    const a = issuer.grant("A", 0)!;
    expect(issuer.grant("B", 100)).toBeUndefined();
    const b = issuer.grant("B", 2500)!;
    // As in the recorded pg-sequence run: 1, refused, 3.
    expect([a.token, b.token]).toEqual([1, 3]);
    expect(() => new TokenIssuer(0)).toThrow(RangeError);
  });
});

describe("fencing-token fencedWrite", () => {
  it("refuses the late write of a holder with a lower token", () => {
    const store = new MemoryCasStore<Fenced<string>>();
    expect(fencedWrite(store, "doc", 7, "B")).toBe("applied");
    expect(fencedWrite(store, "doc", 6, "A")).toBe("stale");
    expect(store.get("doc")?.value).toEqual({ body: "B", fence: 7 });
  });

  it("lets the same holder write again with its token", () => {
    const store = new MemoryCasStore<Fenced<string>>();
    expect(fencedWrite(store, "doc", 7, "first")).toBe("applied");
    expect(fencedWrite(store, "doc", 7, "second")).toBe("applied");
  });

  it("re-reads when another writer gets in between the check and the put", () => {
    const inner = new MemoryCasStore<Fenced<string>>();
    inner.putIf("doc", { body: "init", fence: 0 }, undefined);
    let interfered = false;
    // B writes with token 11 right after A has read and checked (the file-store run's gap).
    const racing: CasStore<Fenced<string>> = {
      get: (key) => inner.get(key),
      putIf: (key, value, expected) => {
        if (!interfered) {
          interfered = true;
          inner.putIf(key, { body: "B", fence: 11 }, expected);
        }
        return inner.putIf(key, value, expected);
      },
    };
    expect(fencedWrite(racing, "doc", 10, "A")).toBe("stale");
    expect(inner.get("doc")?.value).toEqual({ body: "B", fence: 11 });
  });

  it("gives up when the key keeps changing", () => {
    const busy: CasStore<Fenced<string>> = { get: () => undefined, putIf: () => false };
    expect(() => fencedWrite(busy, "doc", 1, "A", 3)).toThrow(/3 attempts/);
  });
});
