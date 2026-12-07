import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import tests from "@/snippets/game-day/alerts.test.yml?raw";
import rules from "@/snippets/game-day/alerts.yml?raw";

/*
 * research/verify/game-day/run.sh runs `promtool check rules alerts.yml` and `promtool test rules
 * alerts.test.yml` (prom/prometheus:v3.8.0), and the same on the rules as they were before the
 * game day, and records the results.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/game-day/results.tsv");
const doc = parse(rules);
const rule = (name: string) =>
  doc.groups[0].rules.find((item: { alert?: string }) => item.alert === name);

describe("game-day alerts.yml", () => {
  it("pages on every alert and names a runbook step", () => {
    for (const item of doc.groups[0].rules) {
      expect(item.labels.severity, item.alert).toBe("page");
      expect(item.annotations.runbook, item.alert).toMatch(/\w/);
    }
  });

  it("waits 1m on the error ratio, the fix the game day found", () => {
    expect(rule("ErrorRatioHigh").for).toBe("1m");
    expect(rule("InstanceDown").for).toBe("30s");
  });

  it("keeps the two-minute burst as a test that expects a page inside it", () => {
    const suite = parse(tests);
    expect(suite.rule_files).toEqual(["alerts.yml"]);
    const burst = suite.tests[0].alert_rule_test;
    expect(burst.map((item: { eval_time: string }) => item.eval_time)).toEqual([
      "1m",
      "2m45s",
      "5m",
    ]);
    expect(burst[1].exp_alerts).toHaveLength(1);
  });

  it("passed promtool check and test in the recorded run, and the old rule never paged", () => {
    const rows = readFileSync(RESULTS, "utf8")
      .trim()
      .split("\n")
      .map((line) => line.split("\t"));
    const value = (metric: string) => rows.find((cells) => cells[6] === metric)?.[7];
    expect(value("check_after")).toBe("SUCCESS: 3 rules found");
    expect(value("test_after")).toBe("SUCCESS");
    expect(value("test_before")).toBe("SUCCESS");
  });
});
