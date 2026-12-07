import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/on-call/alertmanager.yml?raw";

/*
 * research/verify/on-call/run.sh runs `amtool check-config` and `amtool config routes test` on
 * this file (Alertmanager v0.35.1), then starts Alertmanager v0.35.1 with variants of it and
 * posts the same burst of 11 alerts per case. This test reads that record.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/on-call/results.tsv");
const recorded = readFileSync(RESULTS, "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const value = (name: string, metric: string) =>
  recorded.find((cells) => cells[1] === name && cells[2] === metric)?.[3];

const doc = parse(config) as {
  route: {
    group_by: string[];
    routes: { receiver: string; active_time_intervals: string[]; continue?: boolean }[];
  };
  inhibit_rules: { source_matchers: string[]; target_matchers: string[]; equal: string[] }[];
  time_intervals: { name: string; time_intervals: { location: string }[] }[];
};

describe("on-call alertmanager.yml", () => {
  it("passed amtool check-config and routes every alert to both site routes", () => {
    expect(value("alertmanager.yml", "check_config")).toBe("SUCCESS");
    expect(value("alertmanager.yml", "routes_test")).toBe("seoul-oncall,sao-paulo-oncall");
  });

  it("groups by alert name and service, and lets ServiceDown mute its service", () => {
    expect(doc.route.group_by).toEqual(["alertname", "service"]);
    expect(doc.inhibit_rules[0]?.source_matchers).toEqual(['alertname="ServiceDown"']);
    expect(doc.inhibit_rules[0]?.equal).toEqual(["service"]);
  });

  it("turned 11 alerts into 11, 3 and 1 notifications in the recorded run", () => {
    expect(value("ungrouped", "notifications")).toBe("11");
    expect(value("grouped", "notifications")).toBe("3");
    expect(value("grouped_inhibit", "notifications")).toBe("1");
  });

  it("needs `continue` on the first site route for the second site to be paged", () => {
    expect(doc.route.routes[0]?.continue).toBe(true);
    expect(value("other_site_daytime", "receivers")).toBe("sao-paulo-oncall");
    expect(value("other_site_no_continue", "notifications")).toBe("0");
  });

  it("covers each site's daytime in its own time zone", () => {
    expect(doc.time_intervals.map((item) => item.time_intervals[0]?.location)).toEqual([
      "Asia/Seoul",
      "America/Sao_Paulo",
    ]);
  });
});
