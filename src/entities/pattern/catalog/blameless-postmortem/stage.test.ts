import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/blameless-postmortem/copy";
import { followUpOf } from "@/entities/pattern/catalog/blameless-postmortem/simulation";
import {
  itemLabel,
  itemRows,
  outcomeText,
  weekCaption,
} from "@/entities/pattern/catalog/blameless-postmortem/stage";

describe("blameless-postmortem stage", () => {
  it("draws closed items up to their week and open ones up to now", () => {
    const rows = itemRows(followUpOf("tracked"), 3);
    expect(rows.map((row) => [row.item.id, row.closed, row.to])).toEqual([
      ["A1", true, 2],
      ["A2", false, 3],
      ["A3", false, 3],
      ["A4", false, 3],
    ]);
  });

  it("labels items with their priority when they have one", () => {
    const [tracked] = followUpOf("tracked").items;
    const [untracked] = followUpOf("untracked").items;
    expect(tracked && itemLabel(COPY.ko, tracked)).toBe("P0 통합 테스트");
    expect(untracked && itemLabel(COPY.en, untracked)).toBe("Integration test");
  });

  it("names the week-6 outcome of each follow-up", () => {
    expect(outcomeText(COPY.ko, followUpOf("blame"))).toContain("처음과 같음");
    expect(outcomeText(COPY.en, followUpOf("untracked"))).toBe("week 6 repeat: about 1,190 failed");
    expect(outcomeText(COPY.en, followUpOf("tracked"))).toBe(
      "week 6 push stopped by the integration test",
    );
    expect(weekCaption(COPY.ko, followUpOf("tracked"), 2.5)).toBe("통합 테스트 닫힘");
  });
});
