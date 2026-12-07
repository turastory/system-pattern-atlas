import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import tests from "@/snippets/runbook/alerts.test.yml?raw";
import rules from "@/snippets/runbook/alerts.yml?raw";

/*
 * research/verify/runbook/run.sh runs `promtool check rules alerts.yml` and
 * `promtool test rules alerts.test.yml` (prom/prometheus:v3.8.0), loads alerts.yml into
 * Prometheus and records the annotations of the alert that fired.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/runbook/results.tsv");
type Rule = {
  alert: string;
  expr: string;
  labels: Record<string, string>;
  annotations: Record<string, string>;
};
const doc = parse(rules) as { groups: { rules: Rule[] }[] };
const all = doc.groups.flatMap((group) => group.rules);

describe("runbook alerts.yml", () => {
  it("links every alert to a runbook", () => {
    for (const rule of all) expect(rule.annotations.runbook_url, rule.alert).toMatch(/^https:\/\//);
  });

  it("pages on failing writes and opens a ticket on free space", () => {
    expect(all.find((rule) => rule.alert === "RecordWritesFailing")?.labels.severity).toBe("page");
    expect(all.find((rule) => rule.alert === "DataDiskAlmostFull")?.labels.severity).toBe("ticket");
  });

  it("tests that the fired page carries its runbook link", () => {
    const suite = parse(tests);
    const fired = suite.tests[0].alert_rule_test[1].exp_alerts[0];
    expect(fired.exp_annotations.runbook_url).toBe(
      all.find((rule) => rule.alert === "RecordWritesFailing")?.annotations.runbook_url,
    );
  });

  it("passed promtool check and test, and Prometheus served the link on the firing alert", () => {
    const results = readFileSync(RESULTS, "utf8");
    expect(results).toContain("promtool_check\tSUCCESS: 2 rules found");
    expect(results).toContain("promtool_test\tSUCCESS");
    expect(results).toContain(
      "firing_runbook_url\thttps://runbooks.example.com/records-api/record-writes-failing",
    );
  });
});
