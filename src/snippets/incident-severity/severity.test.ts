import { describe, expect, it } from "vitest";

import {
  atlassianLevel,
  compareSchemes,
  levelForRange,
  levelName,
  pagerDutyLevel,
  receiversOf,
  responseOf,
  severityLabel,
  type IncidentFacts,
} from "@/snippets/incident-severity/severity";

const facts = (over: Partial<IncidentFacts>): IncidentFacts => ({
  impact: "down",
  affectedShare: 0,
  dataExposed: false,
  dataLost: false,
  slaBreached: false,
  ...over,
});

describe("PagerDuty levels", () => {
  it.each([
    [
      "customer data exposed",
      facts({ impact: "partial", affectedShare: 0.01, dataExposed: true }),
      1,
    ],
    [
      "most customers blocked past the SLA",
      facts({ impact: "core-impaired", affectedShare: 0.6, slaBreached: true }),
      1,
    ],
    ["web app down for everyone", facts({ impact: "down", affectedShare: 1 }), 2],
    ["exactly half is not a majority", facts({ impact: "down", affectedShare: 0.5 }), 3],
    ["login down for a tenth", facts({ impact: "down", affectedShare: 0.1 }), 3],
    ["no redundancy left", facts({ impact: "no-redundancy" }), 3],
    ["slow but usable", facts({ impact: "degraded", affectedShare: 1 }), 4],
    ["one host out", facts({ impact: "host" }), 4],
    ["cosmetic", facts({ impact: "cosmetic", affectedShare: 1 }), 5],
  ] as const)("%s", (_, input, level) => {
    expect(pagerDutyLevel(input)).toBe(level);
  });
});

describe("Atlassian levels", () => {
  it.each([
    ["down for all customers", facts({ impact: "down", affectedShare: 1 }), 1],
    ["customer data loss", facts({ impact: "partial", affectedShare: 0.001, dataLost: true }), 1],
    ["down for a subset", facts({ impact: "down", affectedShare: 0.1 }), 2],
    ["core function impaired", facts({ impact: "core-impaired", affectedShare: 0.6 }), 2],
    ["usable degradation", facts({ impact: "degraded", affectedShare: 1 }), 3],
    ["anything smaller", facts({ impact: "cosmetic", affectedShare: 1 }), 3],
  ] as const)("%s", (_, input, level) => {
    expect(atlassianLevel(input)).toBe(level);
  });
});

describe("responses", () => {
  it("pages a commander only for SEV-1 and SEV-2 in both schemes", () => {
    expect([1, 2, 3, 4, 5].map((level) => responseOf("pagerduty", level as 1).commander)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
    expect([1, 2, 3].map((level) => responseOf("atlassian", level as 1).commander)).toEqual([
      true,
      true,
      false,
    ]);
  });

  it("pages now for PagerDuty SEV-1 to SEV-4 and Atlassian SEV 1 and 2", () => {
    expect([1, 2, 3, 4, 5].map((level) => responseOf("pagerduty", level as 1).pageNow)).toEqual([
      true,
      true,
      true,
      true,
      false,
    ]);
    expect([1, 2, 3].map((level) => responseOf("atlassian", level as 1).channel)).toEqual([
      "major-incident",
      "major-incident",
      "business-hours",
    ]);
  });

  it("finds where the schemes page differently", () => {
    expect(compareSchemes(facts({ impact: "no-redundancy" }))).toEqual({
      pagerduty: 3,
      atlassian: 3,
      sameLevel: true,
      samePaging: false,
    });
  });

  it("names levels and labels the way each scheme writes them", () => {
    expect(levelName("pagerduty", 2)).toBe("SEV-2");
    expect(levelName("atlassian", 2)).toBe("SEV 2");
    expect(severityLabel(2)).toBe("sev2");
    expect(receiversOf(2)).toEqual(["incident-commander", "service-oncall-high"]);
  });
});

describe("levelForRange", () => {
  it("keeps the more severe level of the two ends", () => {
    expect(levelForRange("pagerduty", facts({ impact: "down" }), { low: 0.3, high: 0.6 })).toBe(2);
    expect(levelForRange("pagerduty", facts({ impact: "down" }), { low: 0.1, high: 0.4 })).toBe(3);
  });
});
