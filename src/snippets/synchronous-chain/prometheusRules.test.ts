import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import rules from "@/snippets/synchronous-chain/prometheus-rules.yml?raw";
import tests from "@/snippets/synchronous-chain/prometheus-rules.test.yml?raw";

/*
 * research/verify/synchronous-chain/run.sh runs `promtool check rules` and `promtool test rules
 * prometheus-rules.test.yml` (promtool 3.5.0 through mise) on this file and records the results.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/synchronous-chain/results.tsv");
type Rule = { record?: string; alert?: string; expr: string; for?: string };
const doc = parse(rules) as { groups: { rules: Rule[] }[] };
const all = doc.groups[0]?.rules ?? [];
const byName = (name: string) => all.find((r) => r.record === name || r.alert === name);

describe("synchronous-chain prometheus-rules.yml", () => {
  it("multiplies the four services' success ratios as exp of a sum of logs", () => {
    expect(byName("job:http_server_requests:success_ratio5m")?.expr).toContain(
      'http_response_status_code!~"5.."',
    );
    const product = byName("chain:checkout_success_ratio:product5m")?.expr ?? "";
    expect(product).toMatch(/^exp\(sum without \(job\) \(ln\(/);
    expect(product).toContain('job=~"checkout|orders|inventory|payments"');
    expect(byName("CheckoutChainBelowObjective")?.expr).toBe(
      "chain:checkout_success_ratio:product5m < 0.999",
    );
  });

  it("expects 0.999 to the fourth power from four services at 0.999", () => {
    const test = (
      parse(tests) as {
        tests: { promql_expr_test: { expr: string; exp_samples: { value: number }[] }[] }[];
      }
    ).tests[0]?.promql_expr_test;
    const product = test?.find((t) => t.expr === "chain:checkout_success_ratio:product5m");
    expect(product?.exp_samples[0]?.value).toBeCloseTo(0.999 ** 4, 12);
  });

  it("passed promtool check and test in the recorded run", () => {
    const results = readFileSync(RESULTS, "utf8");
    expect(results).toContain("promtool_check\tSUCCESS: 3 rules found");
    expect(results).toContain("promtool_test\tSUCCESS");
  });
});
