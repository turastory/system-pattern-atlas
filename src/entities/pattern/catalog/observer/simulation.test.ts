import { describe, expect, it } from "vitest";

import {
  outcomeOf,
  summaryOf,
  touchedFiles,
  type SceneId,
} from "@/entities/pattern/catalog/observer/simulation";

describe("observer scenes", () => {
  it("edits the subject and its test when orders calls every dependent", () => {
    expect(summaryOf("direct")).toEqual({
      existingFiles: 3,
      ordersFiles: 2,
      added: 10,
      removed: 1,
    });
  });

  it("edits only the wiring when the new dependent subscribes", () => {
    expect(summaryOf("observer")).toEqual({
      existingFiles: 1,
      ordersFiles: 0,
      added: 2,
      removed: 0,
    });
    expect(touchedFiles("observer").map((diff) => diff.file)).toEqual(["cmd/app/main.go"]);
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["direct", "addDirect", "observer", "lapsed", "slow", "throws"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
