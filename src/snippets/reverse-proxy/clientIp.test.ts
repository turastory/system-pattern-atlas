import { describe, expect, it } from "vitest";

import { clientIp, parseForwarded } from "@/snippets/reverse-proxy/clientIp";

describe("clientIp", () => {
  it("takes the address the one trusted proxy appended, not the one the client sent", () => {
    // The client sent X-Forwarded-For: 203.0.113.7; nginx appended the address it saw.
    expect(clientIp("172.18.0.5", "203.0.113.7, 172.18.0.2", 1)).toBe("172.18.0.2");
    expect(clientIp("172.18.0.5", "172.18.0.2", 1)).toBe("172.18.0.2");
  });

  it("counts hops from the right, the peer being the nearest proxy", () => {
    const xff = "203.0.113.7, 198.51.100.4, 10.0.0.9";
    expect(clientIp("10.0.0.2", xff, 0)).toBe("10.0.0.2");
    expect(clientIp("10.0.0.2", xff, 2)).toBe("198.51.100.4");
    expect(clientIp("10.0.0.2", xff, 9)).toBe("203.0.113.7");
  });

  it("uses the peer when no header came", () => {
    expect(clientIp("192.0.2.10", undefined, 1)).toBe("192.0.2.10");
  });
});

describe("parseForwarded", () => {
  it("reads RFC 7239 elements in order, quoted values unquoted", () => {
    expect(
      parseForwarded('for=192.0.2.60;proto=http;by=203.0.113.43, For="[2001:db8:cafe::17]:4711"'),
    ).toEqual([
      { for: "192.0.2.60", proto: "http", by: "203.0.113.43" },
      { for: "[2001:db8:cafe::17]:4711" },
    ]);
  });

  it("keeps commas and semicolons inside quotes and skips unknown parameters", () => {
    expect(parseForwarded('for="_hidden;x,y";secret=1;host=shop.example')).toEqual([
      { for: "_hidden;x,y", host: "shop.example" },
    ]);
  });
});
