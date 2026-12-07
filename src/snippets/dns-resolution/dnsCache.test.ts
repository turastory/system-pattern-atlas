import { describe, expect, it } from "vitest";

import { DnsCache, negativeTtl, searchCandidates } from "@/snippets/dns-resolution/dnsCache";

const POD_SEARCH = ["default.svc.cluster.local", "svc.cluster.local", "cluster.local"];

describe("DnsCache", () => {
  it("serves an answer until its TTL passes, then forgets it", () => {
    const cache = new DnsCache();
    cache.putFound("api.app.test.", ["10.88.0.11"], 10, 0);
    expect(cache.get("api.app.test.", 9_999)).toEqual({ kind: "found", addresses: ["10.88.0.11"] });
    expect(cache.ttlLeft("api.app.test.", 2_500)).toBe(7);
    expect(cache.get("api.app.test.", 10_000)).toBeUndefined();
  });

  it("keeps NXDOMAIN for the lesser of the SOA TTL and MINIMUM", () => {
    expect(negativeTtl(30, 10)).toBe(10);
    expect(negativeTtl(900, 86_400)).toBe(900);
    const cache = new DnsCache();
    cache.putNxdomain("new.app.test.", 30, 10, 0);
    expect(cache.get("new.app.test.", 9_000)).toEqual({ kind: "nxdomain" });
    expect(cache.get("new.app.test.", 10_000)).toBeUndefined();
  });
});

describe("searchCandidates", () => {
  it("tries the whole search list first when the name has fewer dots than ndots", () => {
    expect(searchCandidates("api.app.test", POD_SEARCH, 5)).toEqual([
      "api.app.test.default.svc.cluster.local.",
      "api.app.test.svc.cluster.local.",
      "api.app.test.cluster.local.",
      "api.app.test.",
    ]);
  });

  it("asks once for a name that ends in a dot", () => {
    expect(searchCandidates("api.app.test.", POD_SEARCH, 5)).toEqual(["api.app.test."]);
  });

  it("tries the name as is first when it has at least ndots dots", () => {
    expect(searchCandidates("api.app.test", POD_SEARCH, 2)[0]).toBe("api.app.test.");
    expect(searchCandidates("api.app.test", POD_SEARCH, 2)).toHaveLength(4);
  });
});
