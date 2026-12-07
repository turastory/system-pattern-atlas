import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/incident-commander/alertmanager.yml?raw";

/*
 * research/verify/incident-commander/run.sh runs `amtool check-config alertmanager.yml` and
 * `amtool config routes test severity=sevN` (Alertmanager v0.35.1) and records the results in
 * amtool.tsv. This test reads that record, and walks the routes the same way Alertmanager does
 * for a plain `severity` label: children in order, stop at the first match unless `continue`.
 */
const RECORD = resolve(process.cwd(), "evidence/verify/incident-commander/amtool.tsv");
const doc = parse(config) as {
  route: {
    receiver: string;
    routes: { matchers: string[]; receiver: string; continue?: boolean }[];
  };
  receivers: {
    name: string;
    pagerduty_configs?: { severity: string; routing_key_file: string; class?: string }[];
  }[];
};

function matches(matcher: string, value: string): boolean {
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

const recorded = readFileSync(RECORD, "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));

const EXPECTED: Record<string, readonly string[]> = {
  sev1: ["incident-commander", "service-oncall"],
  sev2: ["incident-commander", "service-oncall"],
  sev3: ["service-oncall"],
  sev4: ["no-page"],
  sev5: ["no-page"],
};

describe("incident-commander alertmanager.yml", () => {
  it("passed amtool check-config", () => {
    expect(recorded.find((cells) => cells[2] === "check_config")?.[3]).toBe("SUCCESS");
  });

  it.each(Object.entries(EXPECTED))(
    "routes %s where the amtool record says",
    (label, receivers) => {
      expect(route(label)).toEqual(receivers);
      const amtool = recorded.find((cells) => cells[1] === label && cells[2] === "routes_test");
      expect(amtool?.[3]?.split(",")).toEqual([...receivers]);
    },
  );

  it("pages the commander only for the major incident levels", () => {
    const paged = Object.keys(EXPECTED).filter((label) =>
      route(label).includes("incident-commander"),
    );
    expect(paged).toEqual(["sev1", "sev2"]);
  });

  it("sends both pages as PagerDuty critical (high urgency) with keys read from files", () => {
    for (const receiver of doc.receivers)
      for (const pd of receiver.pagerduty_configs ?? []) {
        expect(pd.severity).toBe("critical");
        expect(pd.routing_key_file).toMatch(/^\//);
      }
    expect(doc.receivers.find((receiver) => receiver.name === "no-page")).toEqual({
      name: "no-page",
    });
  });
});
