import { describe, expect, it } from "vitest";

import {
  between,
  CPU_PEAK,
  ENV,
  LOAD,
  PAGE_COUNT,
  PAGES,
  SERIES,
  USERS,
  WINDOW,
} from "@/entities/pattern/catalog/symptom-based-alerting/simulation";
import { errorRatio, firingIntervals } from "@/snippets/symptom-based-alerting/symptomAlert";

describe("symptom-based-alerting recorded run", () => {
  it("recorded the machine and versions", () => {
    expect(ENV.cores).toBe(14);
    expect(ENV.vmCpus).toBe(4);
    expect(ENV.prometheus).toBe("3.8.0");
    expect(ENV.clientGolang).toBe("v1.25.0");
    expect(ENV.nginx).toBe("nginx/1.30.8");
    expect(ENV.promtoolTest).toBe("SUCCESS");
  });

  it("paged on causes exactly where users got no errors, and on symptoms where they did", () => {
    expect(PAGE_COUNT.cpu).toEqual({ cause: 1, symptom: 0 });
    expect(PAGE_COUNT.replica).toEqual({ cause: 1, symptom: 0 });
    expect(PAGE_COUNT.dep).toEqual({ cause: 0, symptom: 1 });
    expect(PAGE_COUNT.none).toEqual({ cause: 0, symptom: 0 });
    expect(USERS.cpu.bad).toBe(0);
    expect(USERS.replica.bad).toBe(0);
    expect(USERS.dep.bad).toBe(LOAD.bad);
    expect(PAGES.map((page) => page.alert)).toEqual([
      "CPUHigh",
      "EdgeErrorRatioHigh",
      "TargetDown",
    ]);
  });

  it("kept the dependency up and the CPU low while users got 503s", () => {
    const [a, b] = WINDOW.dep;
    expect(between(SERIES.up["sa-dep"]!, a, b).every((p) => p.v === 1)).toBe(true);
    expect(Math.max(...between(SERIES.cpu["sa-app-1"]!, a, b).map((p) => p.v))).toBeLessThan(0.1);
    expect(CPU_PEAK).toBeGreaterThan(0.8);
  });

  it("spread replica 2's traffic over the other two while it was down", () => {
    const [a, b] = WINDOW.replica;
    expect(between(SERIES.up["sa-app-2"]!, a + 4, b).every((p) => p.v === 0)).toBe(true);
    const served = between(SERIES.served["sa-app-1"]!, a + 22, b);
    expect(Math.min(...served.map((p) => p.v))).toBeGreaterThan(48);
  });

  it("agrees with symptomAlert.ts on the error ratio and on for", () => {
    expect(
      errorRatio({}, { "200": USERS.dep.sent - USERS.dep.bad, "500": USERS.dep.bad }),
    ).toBeCloseTo(USERS.dep.bad / USERS.dep.sent);
    // The error ratio alert: 20 s window over 1% for 10 s, evaluated every 2 s here.
    const evaluations = SERIES.errorRatio.map((p) => ({ t: p.s, isTrue: p.v > 0.01 }));
    const [[from, to]] = firingIntervals(evaluations, 10) as [[number, number]];
    const page = PAGES.find((item) => item.alert === "EdgeErrorRatioHigh")!;
    expect(Math.abs(from - page.from)).toBeLessThanOrEqual(2);
    expect(Math.abs(to - page.to)).toBeLessThanOrEqual(2);
  });
});
