import { describe, expect, it } from "vitest";

import {
  CLIENT,
  ENV,
  READING,
  ROUTES,
  SERIES,
  SERIES_COUNT,
} from "@/entities/pattern/catalog/red-method/simulation";

describe("red-method recorded run", () => {
  it("recorded the machine and versions", () => {
    expect(ENV.cores).toBe(14);
    expect(ENV.vmCpus).toBe(4);
    expect(ENV.prometheus).toBe("3.8.0");
    expect(ENV.clientGolang).toBe("v1.25.0");
    expect(ENV.promtoolTest).toBe("SUCCESS");
  });

  it("kept every route's rate through the incidents", () => {
    for (const phase of ["baseline", "search_errors", "cart_slow", "workers_slow"] as const)
      ROUTES.forEach((route, i) =>
        expect(READING[phase].route[route].rate).toBeCloseTo([40, 30, 20, 10][i]!, 0),
      );
    expect(CLIENT["/api/items"].failed).toBe(0);
    expect(CLIENT["/api/search"].failed).toBeGreaterThan(0);
  });

  it("showed the search errors on the route and diluted them over all routes", () => {
    const r = READING.search_errors;
    expect(r.route["/api/search"].errorRatio).toBeGreaterThan(0.04);
    expect(r.allErrorRatio).toBeLessThan(r.route["/api/search"].errorRatio / 2);
    for (const route of ["/api/items", "/api/cart", "/api/checkout"] as const)
      expect(r.route[route].errorRatio).toBe(0);
  });

  it("showed the cart tail on the route's p99 only", () => {
    const r = READING.cart_slow;
    expect(r.route["/api/cart"].p99).toBeGreaterThan(0.3);
    expect(r.route["/api/cart"].p50).toBeLessThan(0.03);
    expect(r.allP99).toBeLessThan(0.1);
    expect(r.route["/api/cart"].errorRatio).toBe(0);
  });

  it("let the checkout queue grow while checkout's RED stayed flat", () => {
    const r = READING.workers_slow;
    expect(r.queue).toBeGreaterThan(100);
    expect(r.jobsDone).toBeCloseTo(5, 0);
    expect(r.route["/api/checkout"].errorRatio).toBe(0);
    expect(r.route["/api/checkout"].p99).toBeLessThan(0.05);
  });

  it("kept the process CPU low throughout", () => {
    const after20 = SERIES.cpu.filter((s) => s.ms >= 20_000).map((s) => s.value);
    expect(Math.max(...after20)).toBeLessThan(0.1);
    expect(SERIES_COUNT).toEqual({ durationBuckets: 60, requestsTotal: 5 });
  });
});
