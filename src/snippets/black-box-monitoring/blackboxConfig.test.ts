import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import blackbox from "@/snippets/black-box-monitoring/blackbox.yml?raw";
import tests from "@/snippets/black-box-monitoring/probe-rules.test.yml?raw";
import rules from "@/snippets/black-box-monitoring/probe-rules.yml?raw";

/*
 * research/verify/black-box-monitoring/run.sh runs `blackbox_exporter --config.check` on
 * blackbox.yml (prom/blackbox-exporter:v0.30.0), `promtool check rules` and `promtool test rules`
 * on probe-rules.yml (prom/prometheus:v3.8.0), then probes with this blackbox.yml and these rules.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/black-box-monitoring/results.tsv");
const modules = parse(blackbox).modules;
const rule = (name: string) =>
  parse(rules).groups[0].rules.find((item: { alert: string }) => item.alert === name);

describe("black-box-monitoring blackbox.yml", () => {
  it("probes HTTP, HTTPS with a trusted CA, TCP and DNS", () => {
    expect(Object.keys(modules)).toEqual(["http_2xx", "https_2xx", "tcp_connect", "dns_shop_a"]);
    expect(modules.https_2xx.http.fail_if_not_ssl).toBe(true);
    expect(modules.https_2xx.http.tls_config.ca_file).toBe("/config/ca.pem");
    expect(modules.https_2xx.http.tls_config.insecure_skip_verify).toBeUndefined();
    expect(modules.dns_shop_a.dns.valid_rcodes).toEqual(["NOERROR"]);
    expect(modules.dns_shop_a.dns.query_type).toBe("A");
  });

  it("keeps every probe under a 5 s timeout", () => {
    for (const name of Object.keys(modules)) expect(modules[name].timeout, name).toBe("5s");
  });

  it("waits out one failed probe and warns two weeks before a certificate expires", () => {
    expect(rule("ProbeFailing")).toMatchObject({ expr: "probe_success == 0", for: "30s" });
    expect(rule("CertExpiringSoon").expr).toBe(
      "(probe_ssl_earliest_cert_expiry - time()) / 86400 < 14",
    );
    const suite = parse(tests);
    expect(suite.tests[0].input_series[0].values).toBe(
      "1 1 1 1 0 1 1 1 1 1 1 1 0 0 0 0 0 0 0 0 1 1 1 1",
    );
    expect(suite.tests[0].alert_rule_test[0].exp_alerts).toEqual([]);
  });

  it("passed blackbox_exporter --config.check and promtool in the recorded run", () => {
    const results = readFileSync(RESULTS, "utf8");
    expect(results).toContain("config_check\tConfig file is ok exiting...");
    expect(results).toContain("promtool_check\tSUCCESS: 2 rules found");
    expect(results).toContain("promtool_test\tSUCCESS");
  });
});
