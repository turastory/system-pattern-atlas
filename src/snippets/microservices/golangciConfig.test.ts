import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/microservices/golangci.yml?raw";

/*
 * research/verify/microservices/run.sh checks this file with golangci-lint 2.15.0
 * (`golangci-lint config verify`), runs it on the lab (0 issues), and runs it again after adding
 * a direct import of the payment package to the order package (1 depguard issue). This test keeps
 * the file in line with that run. depguard settings from the golangci-lint docs
 * (https://golangci-lint.run/docs/linters/configuration/#depguard): rules with files and deny
 * (pkg, desc).
 */
const doc = parse(config);
const rules = doc.linters.settings.depguard.rules as Record<
  string,
  { files: string[]; deny: { pkg: string; desc: string }[] }
>;
const services = ["order", "inventory", "payment"];
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/microservices/results.tsv"),
  "utf8",
);

describe("microservices golangci.yml", () => {
  it("is a golangci-lint v2 config that runs only depguard", () => {
    expect(doc.version).toBe("2");
    expect(doc.linters.default).toBe("none");
    expect(doc.linters.enable).toEqual(["depguard"]);
  });

  it("forbids every service from importing another service's package", () => {
    expect(Object.keys(rules).toSorted()).toEqual(services.toSorted());
    for (const service of services) {
      const rule = rules[service];
      expect(rule?.files).toContain(`**/${service}/*.go`);
      expect(rule?.files).toContain(`**/cmd/${service}-svc/*.go`);
      expect(rule?.deny.map((entry) => entry.pkg).toSorted()).toEqual(
        services
          .filter((other) => other !== service)
          .map((other) => `example.com/shop/${other}`)
          .toSorted(),
      );
      for (const entry of rule?.deny ?? []) expect(entry.desc.length).toBeGreaterThan(0);
    }
  });

  it("passed golangci-lint and caught the shortcut in the recorded run", () => {
    expect(results).toContain("golangci_lint\t2.15.0");
    expect(results).toContain("depguard_config_verify\tOK");
    expect(results).toContain("depguard_lab\tissues=0");
    expect(results).toMatch(/depguard_shortcut\texit=1 issues=1 .*not allowed from list 'order'/);
  });
});
