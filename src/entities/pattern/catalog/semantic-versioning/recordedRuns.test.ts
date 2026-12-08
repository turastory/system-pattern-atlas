import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/semantic-versioning/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/semantic-versioning/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)] as const;
    }),
);
const field = (key: string, name: string) =>
  new RegExp(`(?:^| )${name}=(\\S+)`).exec(results.get(key) ?? "")?.[1];

describe("semantic-versioning recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(results.get("date")).toBe(RECORDED.date);
    expect(results.get("npm")).toBe(RECORDED.npmVersion);
    expect(results.get("node")).toBe(RECORDED.node);
    expect(results.get("go")).toBe(RECORDED.go);
    expect(results.get("cpu")).toBe(RECORDED.cpu);
  });

  it("records what npm installed in each scenario", () => {
    for (const [name, scenario] of Object.entries(RECORDED.npm)) {
      expect(results.get(`published_${name}`), name).toBe(scenario.published.join(","));
      expect(field(`npm_${name}`, "range"), name).toBe(scenario.range);
      expect(field(`npm_${name}`, "installed"), name).toBe(scenario.installed);
      expect(field(`npm_${name}`, "check"), name).toBe(scenario.check);
      expect(results.get(`npm_${name}_out`), name).toBe(scenario.out);
    }
    expect(results.get("npm_major_outdated")).toBe(
      `current=${RECORDED.outdated.current} wanted=${RECORDED.outdated.wanted} latest=${RECORDED.outdated.latest}`,
    );
    for (const key of ["tilde", "exact"] as const)
      expect(results.get(`npm_${key}`)).toBe(
        `range=${RECORDED[key].range} installed=${RECORDED[key].installed} check=${RECORDED[key].check}`,
      );
  });

  it("records the lockfile through npm ci and npm update", () => {
    const [install, ci, update] = RECORDED.lock;
    expect(field("lock_install", "installed")).toBe(install?.installed);
    expect(field("lock_install", "check")).toBe(install?.check);
    expect(field("lock_ci", "installed")).toBe(ci?.installed);
    expect(field("lock_ci", "check")).toBe(ci?.check);
    expect(field("lock_ci", "lock_unchanged")).toBe(String(RECORDED.lockUnchangedByCi));
    expect(field("lock_update", "installed")).toBe(update?.installed);
    expect(field("lock_update", "check")).toBe(update?.check);
  });

  it("records the Go module runs", () => {
    const { mislabel, major, nosuffix } = RECORDED.goRun;
    expect(results.get("go_mislabel_published")).toBe(mislabel.published.join(","));
    expect(results.get("go_mislabel_start")).toBe(`example.com/money ${mislabel.start} test=PASS`);
    expect(results.get("go_mislabel_u")).toBe(mislabel.update);
    expect(results.get("go_mislabel_after")).toBe(
      `example.com/money ${mislabel.afterGet} test=${mislabel.check} ${mislabel.error}`,
    );
    expect(results.get("go_major_versions_v1")).toBe(
      `example.com/money ${major.versionsV1.join(" ")}`,
    );
    expect(results.get("go_major_versions_v2")).toBe(
      `example.com/money/v2 ${major.versionsV2.join(" ")}`,
    );
    expect(results.get("go_major_after")).toBe(
      `example.com/money ${major.afterGet} test=${major.check}`,
    );
    expect(results.get("go_nosuffix_get")).toBe(nosuffix.error);
    expect(results.get("go_nosuffix_after")).toBe(`example.com/money ${nosuffix.after} test=PASS`);
  });
});
