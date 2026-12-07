import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import tests from "@/snippets/symptom-based-alerting/symptom-rules.test.yml?raw";
import rules from "@/snippets/symptom-based-alerting/symptom-rules.yml?raw";
import { route } from "@/snippets/symptom-based-alerting/symptomAlert";

/*
 * research/verify/symptom-based-alerting/run.sh runs `promtool check rules symptom-rules.yml` and
 * `promtool test rules symptom-rules.test.yml` (prom/prometheus:v3.8.0) and records the results.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/symptom-based-alerting/results.tsv");
const doc = parse(rules);
const group = (name: string) =>
  doc.groups.find((item: { name: string }) => item.name === name).rules as {
    alert?: string;
    record?: string;
    expr: string;
    labels?: { severity: string };
  }[];
const alerts = (name: string) => group(name).filter((rule) => rule.alert);

describe("symptom-based-alerting symptom-rules.yml", () => {
  it("pages on every symptom, measured at the client", () => {
    for (const rule of alerts("symptoms")) {
      expect(rule.labels?.severity, rule.alert).toBe(
        route({ name: rule.alert!, measures: "symptom" }),
      );
      expect(rule.expr, rule.alert).toMatch(/^edge:client_request/);
    }
  });

  it("pages on a cause only when it is imminent", () => {
    const imminent = new Set(["AppRedundancyLost", "DiskWillFillIn4h"]);
    for (const rule of alerts("causes"))
      expect(rule.labels?.severity, rule.alert).toBe(
        route({ name: rule.alert!, measures: "cause", isImminent: imminent.has(rule.alert!) }),
      );
  });

  it("counts no response as an error", () => {
    expect(group("symptoms")[0]!.expr).toContain('code=~"5..|000"');
  });

  it("tests a failing edge, a busy CPU, lost redundancy and a filling disk", () => {
    const suite = parse(tests);
    expect(suite.rule_files).toEqual(["symptom-rules.yml"]);
    expect(
      suite.tests.map(
        (test: { alert_rule_test: { alertname: string }[] }) => test.alert_rule_test[0]!.alertname,
      ),
    ).toEqual(["UserErrorRatioHigh", "InstanceCPUHigh", "AppRedundancyLost", "DiskWillFillIn4h"]);
  });

  it("passed promtool check and test in the recorded run", () => {
    const results = readFileSync(RESULTS, "utf8");
    expect(results).toContain("promtool_check\tSUCCESS: 7 rules found");
    expect(results).toContain("promtool_test\tSUCCESS");
  });
});
