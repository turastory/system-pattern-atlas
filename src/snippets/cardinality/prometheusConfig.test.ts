import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/cardinality/prometheus.yml?raw";

/*
 * research/verify/cardinality/run.sh runs `promtool check config` (prom/prometheus:v3.8.0) on
 * this file, and every recorded run scraped with it, rendered with scrape_interval 2s, the
 * ca-app target and the run's sample_limit. Keys: Prometheus configuration docs,
 * <scrape_config>.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/cardinality/results.tsv");
const SCRAPE_CONFIG_KEYS = new Set([
  "job_name",
  "static_configs",
  "scrape_interval",
  "sample_limit",
  "label_limit",
  "label_name_length_limit",
  "label_value_length_limit",
  "scrape_native_histograms",
]);

describe("cardinality prometheus.yml", () => {
  const job = parse(config).scrape_configs[0];

  it("sets the scrape limits", () => {
    expect(job.sample_limit).toBe(5000);
    expect(job.label_limit).toBe(30);
    expect(job.label_name_length_limit).toBe(128);
    expect(job.label_value_length_limit).toBe(512);
    expect(job.scrape_native_histograms).toBe(true);
    for (const key of Object.keys(job)) expect(SCRAPE_CONFIG_KEYS.has(key), key).toBe(true);
  });

  it("passed promtool check config in the recorded run", () => {
    expect(readFileSync(RESULTS, "utf8")).toContain(
      "SUCCESS: prometheus.yml is valid prometheus config file syntax",
    );
  });
});
