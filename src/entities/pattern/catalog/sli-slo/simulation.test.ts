import { describe, expect, it } from "vitest";

import {
  AVAILABILITY,
  BAD_PER_SECOND,
  ENV,
  LATENCY,
  MISSED,
  NGINX_STATUS,
  P99,
  SO_FAR,
  WINDOW_SLI,
  WINDOWS,
} from "@/entities/pattern/catalog/sli-slo/simulation";
import { meets, ratio } from "@/snippets/sli-slo/sli";

describe("sli-slo recorded run", () => {
  it("recorded the machine and versions", () => {
    expect(ENV.cores).toBe(14);
    expect(ENV.vmCpus).toBe(4);
    expect(ENV.prometheus).toBe("3.8.0");
    expect(ENV.clientGolang).toBe("v1.25.0");
    expect(ENV.nginx).toBe("nginx/1.30.8");
    expect(ENV.promtoolTest).toBe("SUCCESS");
  });

  it("counted the outage at nginx and the client, not in the service", () => {
    expect(AVAILABILITY.app).toEqual({ good: 29_441, valid: 29_501 });
    expect(AVAILABILITY.nginx).toEqual({ good: 29_439, valid: 30_001 });
    expect(AVAILABILITY.client).toEqual(AVAILABILITY.nginx);
    expect(NGINX_STATUS).toEqual({ 200: 29_439, 500: 60, 502: 502 });
    const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
    expect(sum(BAD_PER_SECOND.app)).toBe(60);
    expect(sum(BAD_PER_SECOND.nginx)).toBe(562);
    expect(sum(BAD_PER_SECOND.app.slice(240, 250))).toBe(0);
  });

  it("meets 99% and misses 99.9% in the service's count; misses 99% at nginx", () => {
    expect(meets(AVAILABILITY.app, 0.99)).toBe(true);
    expect(meets(AVAILABILITY.app, 0.999)).toBe(false);
    expect(meets(AVAILABILITY.nginx, 0.99)).toBe(false);
    expect(SO_FAR.app.at(-1)!.v).toBeCloseTo(ratio(AVAILABILITY.app), 4);
    expect(SO_FAR.nginx.at(-1)!.v).toBeCloseTo(ratio(AVAILABILITY.nginx), 4);
  });

  it("gave a mean of window p99s that is neither the run's p99 nor the SLI", () => {
    expect(WINDOWS).toHaveLength(30);
    expect(WINDOWS.filter((w) => w.p99 > 0.1)).toHaveLength(P99.windowsOver);
    expect(P99.windowsOver).toBe(6);
    const mean = WINDOWS.reduce((s, w) => s + w.p99, 0) / WINDOWS.length;
    expect(mean).toBeCloseTo(P99.meanOfWindows, 5);
    expect(P99.run).toBeLessThan(P99.meanOfWindows);
    expect(LATENCY.app).toEqual({ good: 29_259, valid: 29_441 });
    expect(ratio(LATENCY.nginx)).toBeCloseTo(ratio(LATENCY.app), 4);
  });
});

describe("sli-slo window model", () => {
  it("misses only in the rolling window, from day 41 to 54", () => {
    expect(MISSED.calendar).toEqual([]);
    expect(MISSED.rolling).toEqual(Array.from({ length: 14 }, (_, i) => 40 + i));
    expect(WINDOW_SLI[29]!.calendar).toBeCloseTo(1 - 2_600 / 3_000_000, 12);
    expect(WINDOW_SLI[40]!.rolling).toBeCloseTo(1 - 3_160 / 2_800_000, 12);
  });
});
