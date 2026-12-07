import { describe, expect, it } from "vitest";

import {
  isNight,
  loadOf,
  onCallAt,
  pagesOf,
  type AlertEvent,
  type Rotation,
} from "@/snippets/on-call/oncall";

const seoul = { name: "seoul", utcOffset: 9, people: ["A1", "A2"] };
const saoPaulo = { name: "sao-paulo", utcOffset: -3, people: ["B1", "B2"] };
const single: Rotation = { mode: "24x7", sites: [seoul], handoffDays: 7, dayStartHour: 9 };
const sun: Rotation = {
  mode: "follow-the-sun",
  sites: [seoul, saoPaulo],
  handoffDays: 7,
  dayStartHour: 9,
};

/** One problem on checkout at `atMin`: ServiceDown plus two rules on two instances. */
function problem(atMin: number): AlertEvent[] {
  const alerts: AlertEvent[] = [
    { atMin, durationMin: 30, labels: { alertname: "ServiceDown", service: "checkout" } },
  ];
  for (const alertname of ["HighErrorRate", "HighLatency"])
    for (const instance of ["c-1", "c-2"])
      alerts.push({ atMin, durationMin: 30, labels: { alertname, service: "checkout", instance } });
  return alerts;
}

/** A blip that crosses the threshold three times for one minute each. */
const blip = (atMin: number): AlertEvent[] =>
  [0, 3, 6].map((offset) => ({
    atMin: atMin + offset,
    durationMin: 1,
    labels: { alertname: "HighLatency", service: "search", instance: "s-1" },
  }));

describe("on-call paging rules", () => {
  it("pages once per alert without grouping, once per group with it, once with inhibition", () => {
    const alerts = problem(60);
    expect(pagesOf(alerts, { forMin: 0, groupBy: ["..."] }, single)).toHaveLength(5);
    expect(pagesOf(alerts, { forMin: 0, groupBy: ["alertname", "service"] }, single)).toHaveLength(
      3,
    );
    const inhibited = pagesOf(
      alerts,
      {
        forMin: 0,
        groupBy: ["alertname", "service"],
        inhibit: { sourceAlertname: "ServiceDown", equal: ["service"] },
      },
      single,
    );
    expect(inhibited.map((page) => page.groupKey)).toEqual([
      "alertname=ServiceDown,service=checkout",
    ]);
  });

  it("pages every flap without `for` and none with `for: 5m`", () => {
    expect(pagesOf(blip(0), { forMin: 0, groupBy: ["alertname", "service"] }, single)).toHaveLength(
      3,
    );
    expect(pagesOf(blip(0), { forMin: 5, groupBy: ["alertname", "service"] }, single)).toHaveLength(
      0,
    );
    const late = pagesOf(problem(0), { forMin: 5, groupBy: ["alertname", "service"] }, single);
    expect(late.every((page) => page.atMin === 5)).toBe(true);
  });

  it("hands the pager to the site in its daytime", () => {
    // 00:00 UTC is 09:00 in Seoul and 21:00 in Sao Paulo.
    expect(onCallAt(sun, 0).site.name).toBe("seoul");
    // 12:00 UTC is 21:00 in Seoul and 09:00 in Sao Paulo.
    expect(onCallAt(sun, 12 * 60).site.name).toBe("sao-paulo");
    expect(onCallAt(single, 12 * 60)).toMatchObject({ person: "A1", site: { name: "seoul" } });
    expect(onCallAt(single, 7 * 24 * 60).person).toBe("A2");
    expect(isNight(23)).toBe(true);
    expect(isNight(7)).toBe(false);
  });

  it("counts night pages and shifts over the budget", () => {
    // 15:00 UTC is midnight in Seoul.
    const alerts = [...problem(15 * 60), ...blip(15 * 60 + 40)];
    const single24 = loadOf(pagesOf(alerts, { forMin: 0, groupBy: ["..."] }, single), 1, single);
    expect(single24.pages).toBe(8);
    expect(single24.nightPages).toBe(8);
    expect(single24.maxNightPagesPerPerson).toBe(8);
    expect(single24.shiftsOverBudget).toBe(1);
    const sun24 = loadOf(pagesOf(alerts, { forMin: 0, groupBy: ["..."] }, sun), 1, sun);
    expect(sun24.nightPages).toBe(0);
  });
});
