import { describe, expect, it } from "vitest";

import {
  BASE,
  CLASSIC,
  ENV,
  LIMIT,
  NATIVE,
  RAW,
  SAMPLE_LIMIT,
  TEMPLATE,
  USERS,
} from "@/entities/pattern/catalog/cardinality/simulation";
import { metricSeries, passesSampleLimit } from "@/snippets/cardinality/seriesCount";

describe("cardinality recorded runs", () => {
  it("recorded the machine and versions", () => {
    expect(ENV.cores).toBe(14);
    expect(ENV.vmCpus).toBe(4);
    expect(ENV.prometheus).toBe("3.8.0");
    expect(ENV.clientGolang).toBe("v1.25.0");
    expect(ENV.promtool).toContain("SUCCESS");
  });

  it("added one series per user id, and the costs grew with them", () => {
    expect(BASE.requestsSeries).toBe(6);
    for (const run of USERS) {
      expect(run.requestsSeries).toBe(metricSeries(6 + run.n, "counter"));
      expect(run.headSeries - BASE.headSeries).toBe(run.n);
    }
    const top = USERS.at(-1)!;
    expect(top.promRssBytes).toBeGreaterThan(BASE.promRssBytes * 4);
    expect(top.scrapeS).toBeGreaterThan(BASE.scrapeS * 100);
    expect(top.queryMs).toBeGreaterThan(BASE.queryMs * 500);
  });

  it("multiplied series by the buckets of a classic histogram but not a native one", () => {
    const classic = CLASSIC.find((r) => r.n === 10_000)!;
    const native = NATIVE.find((r) => r.n === 10_000)!;
    expect(classic.durationSeries).toBe(metricSeries(10_006, "classic-histogram", 11));
    expect(native.durationSeries).toBe(metricSeries(10_006, "native-histogram"));
    expect(classic.promRssBytes).toBeGreaterThan(native.promRssBytes * 2);
    expect(classic.p99QueryMs!).toBeGreaterThan(native.p99QueryMs! * 5);
  });

  it("collapsed 10,000 paths into the base series with route templates", () => {
    expect(RAW.headSeries - BASE.headSeries).toBe(10_000);
    expect(TEMPLATE.headSeries).toBe(BASE.headSeries);
    expect(TEMPLATE.requestsSeries).toBe(6);
  });

  it("failed every scrape over sample_limit and stored nothing from the app", () => {
    expect(passesSampleLimit(LIMIT.samplesScraped, SAMPLE_LIMIT)).toBe(false);
    expect(LIMIT.up).toBe(0);
    expect(LIMIT.requestsSeries).toBe(0);
    expect(LIMIT.exceeded).toBe(15);
    expect(LIMIT.headSeries).toBeGreaterThan(BASE.headSeries);
  });
});
