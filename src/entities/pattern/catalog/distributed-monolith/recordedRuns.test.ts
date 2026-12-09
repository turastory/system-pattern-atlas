import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/distributed-monolith/recordedRuns";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
const rows = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/distributed-monolith/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const [key, ...rest] = line.split("\t");
      return [key!, rest.join("\t")] as const;
    }),
);
const value = (key: string): string => {
  const row = rows.get(key);
  if (row === undefined) throw new Error(`no row ${key}`);
  return row;
};
const num = (key: string, field: string): number => {
  const pair = value(key)
    .split(" ")
    .find((part) => part.startsWith(`${field}=`));
  if (!pair) throw new Error(`no ${field} in ${key}`);
  return Number(pair.slice(field.length + 1));
};

describe("distributed-monolith recorded run matches results.tsv", () => {
  it("records the date, versions, machine and checks", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("go")).toBe(RECORDED.go);
    expect(value("cpu")).toBe(RECORDED.cpu);
    expect(value("model_deterministic")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("dm_actionlint")).toMatch(
      new RegExp(`^version=${RECORDED.actionlint} result=no_findings `),
    );
  });

  it("copies the parameters", () => {
    expect(num("dm_params", "seed")).toBe(RECORDED.params.seed);
    expect(num("dm_params", "changes")).toBe(RECORDED.params.changes);
    expect(num("dm_params", "contract_changes")).toBe(RECORDED.params.contractChanges);
    expect(num("dm_params", "read_share")).toBe(RECORDED.params.readShare);
    expect(num("dm_params", "requests")).toBe(RECORDED.params.requests);
    expect(num("dm_params", "fail_rate")).toBe(RECORDED.params.failRate);
  });

  it.each([
    ["distributed-monolith", RECORDED.monolith],
    ["bounded", RECORDED.bounded],
  ] as const)("copies the %s change costs and traffic", (shape, recorded) => {
    const change = `dm_change_${shape}`;
    expect(num(change, "mean_touched")).toBe(recorded.meanTouched);
    expect(num(change, "deploys")).toBe(recorded.deploys);
    expect(num(change, "releases")).toBe(recorded.releases);
    expect(num(change, "lockstep_releases")).toBe(recorded.lockstepReleases);
    expect(num(change, "max_release")).toBe(recorded.maxRelease);
    expect(num(`dm_traffic_${shape}_down_none`, "accepted")).toBe(recorded.accepted);
    expect(num(`dm_traffic_${shape}_down_none`, "accepted_pct")).toBe(recorded.acceptedPct);
    expect(num(`dm_traffic_${shape}_down_notify`, "accepted")).toBe(recorded.notifyDownAccepted);
  });

  it("copies the deliveries the bounded shape deferred", () => {
    expect(num("dm_traffic_bounded_down_none", "deferred")).toBe(RECORDED.bounded.deferred);
    expect(num("dm_traffic_bounded_down_notify", "deferred")).toBe(
      RECORDED.bounded.notifyDownDeferred,
    );
  });
});
