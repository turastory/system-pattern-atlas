import { describe, expect, it } from "vitest";

import { BASE_PARAMS, BREAKER, replay } from "@/entities/pattern/catalog/fallback/simulation";
import { callBars, stageMarks } from "@/entities/pattern/catalog/fallback/stage";

describe("fallback stage", () => {
  it("keeps a hanging call at the service until its timeout", () => {
    const sim = replay({ ...BASE_PARAMS, outage: { mode: "hang", fromMs: 0 } }, 300);
    const [mark] = stageMarks(sim).filter((item) => item.key === "p0");
    expect(mark).toMatchObject({ lane: "primary", t: 1 });
    expect(
      stageMarks(replay({ ...BASE_PARAMS, outage: { mode: "hang", fromMs: 0 } }, 610)),
    ).not.toContainEqual(expect.objectContaining({ key: "p0" }));
  });

  it("sends an error back with a cross", () => {
    const sim = replay({ ...BASE_PARAMS, outage: { mode: "error", fromMs: 0 } }, 20);
    expect(stageMarks(sim)).toContainEqual(
      expect.objectContaining({ key: "p0", failed: true, tone: "fail" }),
    );
  });

  it("colours bars by what the caller got", () => {
    const sim = replay(
      { ...BASE_PARAMS, breaker: BREAKER, outage: { mode: "hang", fromMs: 800 } },
      3200,
    );
    const tones = new Set(
      callBars(sim)
        .filter((bar) => bar.done)
        .map((bar) => bar.tone),
    );
    expect(tones).toEqual(new Set(["on", "block"]));
  });
});
