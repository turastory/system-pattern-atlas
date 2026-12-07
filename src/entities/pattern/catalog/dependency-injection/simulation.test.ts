import { describe, expect, it } from "vitest";

import { RECORDED, TESTS } from "@/entities/pattern/catalog/dependency-injection/recordedRuns";
import {
  foundAt,
  outcomeOf,
  recordedResults,
  runTests,
  SCENES,
  STAGES,
  type SceneId,
} from "@/entities/pattern/catalog/dependency-injection/simulation";

describe("dependency-injection model", () => {
  it("replays the recorded test results on the page's example", async () => {
    expect(await runTests("hiddenNoInfra")).toEqual(recordedResults("hiddenNoInfra"));
    expect(await runTests("hiddenInfra")).toEqual(recordedResults("hiddenInfra"));
    expect(await runTests("injectedFakes")).toEqual(recordedResults("injectedFakes"));
  });

  it("fails only the clock test when the infrastructure is there but the clock is not injectable", async () => {
    const results = await runTests("hiddenInfra");
    expect(TESTS.filter((_, i) => !results[i])).toEqual([
      "ends the trial 14 days later across a leap day",
    ]);
  });

  it("finds the missing dependency at compile time, at startup, or on the first invite", () => {
    expect(STAGES).toHaveLength(2 + RECORDED.wiring.requests.length);
    expect(STAGES[foundAt("manual")]).toBe("compile");
    expect(STAGES[foundAt("container")]).toBe("startup");
    expect(STAGES[foundAt("locator")]).toBe("request-6");
    expect(RECORDED.wiring.requests.indexOf("invite") + 1).toBe(RECORDED.wiring.locatorFailedAt);
  });

  it("ends every scene as its chapter tells it", () => {
    expect(
      Object.fromEntries(Object.keys(SCENES).map((id) => [id, outcomeOf(id as SceneId)])),
    ).toEqual({
      hidden: "needs-infra",
      injected: "runs-anywhere",
      root: "one-file",
      container: "at-startup",
      locator: "at-request",
    });
  });
});
