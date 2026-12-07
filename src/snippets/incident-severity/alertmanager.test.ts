import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/incident-severity/alertmanager.yml?raw";
import { receiversOf, severityLabel, type Level } from "@/snippets/incident-severity/severity";

/*
 * research/verify/incident-severity/run.sh runs `amtool check-config alertmanager.yml` and
 * `amtool config routes test severity=sevN` (Alertmanager v0.35.1) and records the results.
 * This test reads that record, and walks the routes the same way Alertmanager does for a
 * plain `severity` label: children in order, stop at the first match unless `continue`.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/incident-severity/results.tsv");
const doc = parse(config) as {
  route: {
    receiver: string;
    routes: { matchers: string[]; receiver: string; continue?: boolean }[];
  };
  receivers: {
    name: string;
    pagerduty_configs?: { severity: string; routing_key_file: string }[];
    webhook_configs?: { url: string }[];
  }[];
};

function matches(matcher: string, value: string): boolean {
  const eq = /^severity="([^"]+)"$/.exec(matcher);
  if (eq) return eq[1] === value;
  const re = /^severity=~"([^"]+)"$/.exec(matcher);
  if (re?.[1]) return new RegExp(`^(?:${re[1]})$`).test(value);
  throw new Error(`unexpected matcher ${matcher}`);
}

function route(label: string): string[] {
  const found: string[] = [];
  for (const child of doc.route.routes) {
    if (!child.matchers.every((matcher) => matches(matcher, label))) continue;
    found.push(child.receiver);
    if (!child.continue) break;
  }
  return found.length > 0 ? found : [doc.route.receiver];
}

const recorded = readFileSync(RESULTS, "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));

describe("incident-severity alertmanager.yml", () => {
  it("passed amtool check-config", () => {
    expect(recorded.find((cells) => cells[2] === "check_config")?.[3]).toBe("SUCCESS");
  });

  it.each([1, 2, 3, 4, 5] as Level[])(
    "routes sev%i where severity.ts and the amtool record say",
    (level) => {
      const label = severityLabel(level);
      expect(route(label)).toEqual(receiversOf(level));
      const amtool = recorded.find((cells) => cells[1] === label && cells[2] === "routes_test");
      expect(amtool?.[3]?.split(",")).toEqual([...receiversOf(level)]);
    },
  );

  it("sends pages as PagerDuty critical (high urgency) or warning (low urgency)", () => {
    const severity = (name: string) =>
      doc.receivers.find((receiver) => receiver.name === name)?.pagerduty_configs?.[0]?.severity;
    expect(severity("incident-commander")).toBe("critical");
    expect(severity("service-oncall-high")).toBe("critical");
    expect(severity("service-oncall-low")).toBe("warning");
  });

  it("reads routing keys from files rather than holding them inline", () => {
    for (const receiver of doc.receivers)
      for (const pd of receiver.pagerduty_configs ?? []) expect(pd.routing_key_file).toMatch(/^\//);
  });
});
