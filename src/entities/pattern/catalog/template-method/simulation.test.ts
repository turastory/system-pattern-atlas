import { describe, expect, it } from "vitest";

import { RECORDED, TESTS } from "@/entities/pattern/catalog/template-method/recordedRuns";
import {
  framesOf,
  hookAuditCount,
  lineAccepted,
  outcomeOf,
  SCENE_IDS,
  testsBefore,
} from "@/entities/pattern/catalog/template-method/simulation";

describe("template-method model", () => {
  it("fails only the close test in each job before the fix", () => {
    const before = testsBefore();
    expect(before.filter(Boolean)).toHaveLength(RECORDED.tests.copied.before);
    expect(
      before.map((pass, i) => (pass ? null : TESTS[i % TESTS.length])).filter(Boolean),
    ).toEqual([
      RECORDED.tests.failedBefore,
      RECORDED.tests.failedBefore,
      RECORDED.tests.failedBefore,
    ]);
  });

  it("ends the fix scene with 12 of 12 on both shapes", () => {
    const last = framesOf("fix").at(-1);
    expect(last?.rows.map((row) => row.value)).toEqual([
      { kind: "ratio", n: 12, total: 12, tone: "probe" },
      { kind: "ratio", n: 12, total: 12, tone: "probe" },
    ]);
  });

  it("replays the Go input and the hook count on the page's example", () => {
    expect(lineAccepted()).toEqual([true, true, false, true]);
    expect(lineAccepted().filter(Boolean)).toHaveLength(RECORDED.goShapes.funcs.imported);
    expect(hookAuditCount()).toBe(RECORDED.fragile.hookAuditedAfter);
  });

  it("double counts only the inheriting subclass after the refactor", () => {
    const last = framesOf("fragile").at(-1);
    expect(last?.rows.map((row) => row.value?.n)).toEqual([3, 6, 3, 3]);
  });

  it("ends every scene as its chapter tells it", () => {
    expect(Object.fromEntries(SCENE_IDS.map((id) => [id, outcomeOf(id)]))).toEqual({
      copied: "repeated",
      fix: "one-place",
      fragile: "double-counted",
      go: "not-dispatched",
    });
  });
});
