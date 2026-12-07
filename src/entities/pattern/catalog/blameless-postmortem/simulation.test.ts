import { describe, expect, it } from "vitest";

import {
  followUpOf,
  INCIDENT,
  incidentAt,
  ITEMS,
  recorded,
  THUMB,
  WEEKS,
} from "@/entities/pattern/catalog/blameless-postmortem/simulation";

describe("blameless-postmortem recorded incident", () => {
  it("reads the timeline in order: push, pending, firing, rollback", () => {
    expect(INCIDENT.events.map((event) => event.kind)).toEqual([
      "push",
      "pending",
      "firing",
      "rollback",
    ]);
    expect(INCIDENT.seconds).toBe(170);
  });

  it("counts the access-log failures so far", () => {
    expect(incidentAt(29).failed).toBe(0);
    expect(incidentAt(INCIDENT.seconds).failed).toBeGreaterThan(5000);
    expect(incidentAt(95).last?.kind).toBe("firing");
  });

  it("keeps the action items the recorded write-ups listed", () => {
    for (const id of ["A1", "A2", "A3", "A4", "B1", "B2"] as const) {
      const variant = id.startsWith("A") ? "factors" : "blameful";
      const item = ITEMS[id];
      const [kind, priority] = recorded("pm/writeup", variant, `item_${id}`).split(" ");
      expect({ kind, priority }, id).toEqual({ kind: item.kind, priority: item.priority });
    }
  });
});

describe("blameless-postmortem follow-up model", () => {
  it("repeats the incident at full size without a postmortem or with the blaming one", () => {
    expect(followUpOf("none").recurrenceFailed).toBe(INCIDENT.failedTotal);
    const blame = followUpOf("blame");
    expect(blame.closedWeek).toEqual({ B1: 2, B2: 6 });
    expect(blame.recurrenceFailed).toBe(INCIDENT.failedTotal);
  });

  it("closes the small items first when untracked and leaves the test open", () => {
    const untracked = followUpOf("untracked");
    expect(untracked.closedWeek).toEqual({ A4: 2, A3: 6, A1: null, A2: null });
    expect(untracked.blocked).toBe(false);
    expect(untracked.recurrenceFailed).toBe(1186);
  });

  it("closes the P0 test in week 2 when tracked and stops the week-6 push", () => {
    const tracked = followUpOf("tracked");
    expect(tracked.closedWeek).toEqual({ A1: 2, A2: 5, A3: 6, A4: 6.5 });
    expect(tracked.blocked).toBe(true);
    expect(tracked.recurrenceFailed).toBe(0);
    expect(tracked.byWeek.at(-1)).toEqual({ week: WEEKS, open: 0, closed: 4 });
  });

  it("plays the whole axis in the thumbnail before it holds", () => {
    expect((THUMB.stillAtMs / 1000) * THUMB.weeksPerSecond).toBeGreaterThanOrEqual(WEEKS);
  });
});
