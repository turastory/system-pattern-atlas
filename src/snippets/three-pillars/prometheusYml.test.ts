import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/three-pillars/prometheus.yml?raw";

/*
 * research/verify/three-pillars/run.mjs runs `promtool check config` (prom/prometheus:v3.8.0) on
 * this file, then starts Prometheus with it and --enable-feature=exemplar-storage.
 */
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/three-pillars/results.tsv"),
  "utf8",
);
const doc = parse(config) as {
  global: { scrape_interval: string; scrape_protocols: string[] };
  storage: { exemplars: { max_exemplars: number } };
  scrape_configs: { job_name: string; static_configs: { targets: string[] }[] }[];
};

describe("three-pillars prometheus.yml", () => {
  it("passed promtool check config and stored exemplars in the recorded run", () => {
    expect(results).toContain(
      "promtool_check\tSUCCESS: prometheus.yml is valid prometheus config file syntax",
    );
    expect(results).toMatch(/exemplars_shop\t[1-9]\d*/);
  });

  it("asks for OpenMetrics first and keeps an exemplar buffer", () => {
    expect(doc.global.scrape_protocols[0]).toBe("OpenMetricsText1.0.0");
    expect(doc.storage.exemplars.max_exemplars).toBeGreaterThan(0);
  });

  it("scrapes both services every 5 s", () => {
    expect(doc.global.scrape_interval).toBe("5s");
    expect(doc.scrape_configs.map((c) => [c.job_name, c.static_configs[0]!.targets[0]])).toEqual([
      ["shop", "tp-shop:8080"],
      ["inventory", "tp-inventory:8081"],
    ]);
  });
});
