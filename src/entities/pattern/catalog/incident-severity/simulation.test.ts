import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  CLASSIFIED,
  ESCALATION,
  escalationAt,
  rangeLevels,
  rowsShown,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/incident-severity/simulation";
import { levelName } from "@/snippets/incident-severity/severity";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
const recorded = readFileSync(
  resolve(process.cwd(), "evidence/verify/incident-severity/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const value = (id: string, metric: string) =>
  recorded.find(
    (cells) => cells[0] === "sev/classify" && cells[1] === id && cells[2] === metric,
  )?.[3];

describe("incident severity sample", () => {
  it("classifies every incident as the recorded run did", () => {
    expect(CLASSIFIED).toHaveLength(8);
    for (const row of CLASSIFIED) {
      expect(levelName("pagerduty", row.pagerduty), row.id).toBe(value(row.id, "pagerduty_level"));
      expect(levelName("atlassian", row.atlassian), row.id).toBe(value(row.id, "atlassian_level"));
    }
  });

  it("counts two SEV-1, one SEV-2, three SEV-3 and one each of SEV-4 and SEV-5", () => {
    const count = (level: number) => CLASSIFIED.filter((row) => row.pagerduty === level).length;
    expect([1, 2, 3, 4, 5].map(count)).toEqual([2, 1, 3, 1, 1]);
  });

  it("gives the same level number to two incidents and pages two differently", () => {
    expect(
      CLASSIFIED.filter((row) => row.pagerduty === row.atlassian).map((row) => row.id),
    ).toEqual(["data-exposed", "no-redundancy"]);
    expect(CLASSIFIED.filter((row) => row.pagingDiffers).map((row) => row.id)).toEqual([
      "search-slow",
      "no-redundancy",
    ]);
  });

  it("rates customer data loss SEV-3 at PagerDuty and SEV 1 at Atlassian", () => {
    const lost = CLASSIFIED.find((row) => row.id === "data-lost");
    expect([lost?.pagerduty, lost?.atlassian]).toEqual([3, 1]);
  });

  it("takes SEV-2 for a 30% to 60% estimate", () => {
    expect(rangeLevels()).toEqual({ low: 3, high: 2, chosen: 2 });
    expect(value("range", "pagerduty_level")).toBe("SEV-2");
  });

  it("raises the growing incident from SEV-4 to SEV-3 at 12 min and SEV-2 at 26 min", () => {
    expect(escalationAt(0).level).toBe(4);
    expect(escalationAt(11.9).level).toBe(4);
    expect(escalationAt(12).level).toBe(3);
    expect(escalationAt(26).level).toBe(2);
    expect(escalationAt(ESCALATION.untilMin).changes.map((change) => change.atMin)).toEqual([
      0, 12, 26,
    ]);
  });

  it("shows every row in the thumbnail's still frame", () => {
    expect(rowsShown(THUMBNAIL_SCENARIO.stillAtMs)).toBe(8);
    expect(rowsShown(0)).toBe(1);
  });
});
