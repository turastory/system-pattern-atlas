import { describe, expect, it } from "vitest";

import {
  compareReads,
  MIGRATION,
  requestAt,
  rulesAt,
  shareOnNew,
  systemFor,
} from "@/snippets/strangler-fig/strangler";

const mix = Array.from({ length: 1000 }, (_, i) => requestAt(i));

describe("strangler fig routing table", () => {
  it("keeps everything on the legacy system until an endpoint moves", () => {
    expect(systemFor(rulesAt(0), "GET", "/catalog/1")).toBe("legacy");
    expect(systemFor(rulesAt(1), "GET", "/catalog/1")).toBe("modern");
    expect(systemFor(rulesAt(2), "GET", "/orders/7")).toBe("modern");
    expect(systemFor(rulesAt(2), "POST", "/orders")).toBe("legacy");
    expect(systemFor(rulesAt(3), "POST", "/orders")).toBe("modern");
    expect(systemFor(rulesAt(3), "GET", "/customers/3")).toBe("legacy");
  });

  it("moves 40, 70, 90 and 100 percent of the mix over four steps", () => {
    expect([0, 1, 2, 3, 4].map((step) => shareOnNew(rulesAt(step), mix))).toEqual([
      0, 0.4, 0.7, 0.9, 1,
    ]);
    expect(MIGRATION.map((rule) => rule.step)).toEqual([1, 2, 3, 4]);
  });

  it("rolls back by dropping the last rule", () => {
    expect(systemFor(rulesAt(3 - 1), "POST", "/orders")).toBe("legacy");
  });

  it("counts different answers and still returns the legacy one", () => {
    const reads = [1, 2, 3].map((id) => ({ method: "GET", path: `/orders/${id}` }));
    const result = compareReads(
      reads,
      (request) => request.path,
      (request) => (request.path.endsWith("2") ? "wrong" : request.path),
    );
    expect(result.answers).toEqual(["/orders/1", "/orders/2", "/orders/3"]);
    expect(result.differ).toEqual([{ method: "GET", path: "/orders/2" }]);
    expect(() => compareReads([{ method: "POST", path: "/orders" }], String, String)).toThrow(
      "not a read",
    );
  });
});
