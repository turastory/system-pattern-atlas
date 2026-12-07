import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/layered-architecture/recordedRuns";
import {
  GRADES,
  hopsAllowed,
  outcomeOf,
  SCENES,
  stateAt,
  THUMBNAIL_SCENE,
  type Scene,
  type SceneId,
} from "@/entities/pattern/catalog/layered-architecture/simulation";

const scene = (id: SceneId): Scene => SCENES[id];
const end = (id: SceneId) => stateAt(scene(id), scene(id).beats.length);

describe("layered-architecture model", () => {
  it("grades the member with the example's rule", () => {
    expect(GRADES).toEqual({ before: "gold", after: "silver", points: 1500, newGoldAt: 2000 });
    expect(`${GRADES.before}/${GRADES.before}`).toBe(RECORDED.rule.before);
    expect(end("mixed").grades).toEqual({ http: "silver", cli: "gold" });
    expect(`${end("mixed").grades.http}/${end("mixed").grades.cli}`).toBe(
      RECORDED.rule.oneCopyChanged,
    );
    expect(end("layered").grades).toEqual({ http: "silver", cli: "silver" });
  });

  it("passes the business layer on every closed call and skips it only when open", () => {
    const closed = scene("closed");
    for (const beat of closed.beats)
      if (beat.kind === "call") expect(hopsAllowed(closed, beat.path)).toBe(true);
    expect(end("closed").skips).toBe(0);
    expect(
      Object.entries(end("closed").methods)
        .filter(([, pass]) => pass)
        .map(([name]) => name),
    ).toEqual(RECORDED.closed.passThrough);
    const open = scene("open");
    const skipping = open.beats.filter(
      (beat) => beat.kind === "call" && !hopsAllowed({ ...open, layering: "closed" }, beat.path),
    );
    expect(skipping).toHaveLength(RECORDED.closed.passThrough.length);
    for (const beat of open.beats)
      if (beat.kind === "call") expect(hopsAllowed(open, beat.path)).toBe(true);
    expect(open.boxes.filter((box) => box.band === "business")).toHaveLength(
      RECORDED.open.businessMethods,
    );
  });

  it("edits the recorded files for the new field, bottom up", () => {
    expect(end("ripple").edited).toEqual([
      "memberRepository.ts",
      "memberService.ts",
      "dto.ts",
      "memberController.ts",
    ]);
    expect(end("ripple").edited.toSorted()).toEqual(
      RECORDED.field.layeredFilesEdited.map((file) => file.split("/")[1]).toSorted(),
    );
  });

  it("draws an upward import that only the linters catch", () => {
    const guard = scene("guard");
    expect(hopsAllowed(guard, ["memberRepository.ts", "dto.ts"])).toBe(false);
    expect(end("guard").checks).toEqual([
      { tool: "tsc", caught: false },
      { tool: "eslint", caught: true },
      { tool: "go build", caught: false },
      { tool: "depguard", caught: true },
    ]);
  });

  it("ends every scene as its chapter tells it", () => {
    expect(
      Object.fromEntries(Object.keys(SCENES).map((id) => [id, outcomeOf(id as SceneId)])),
    ).toEqual({
      mixed: "mismatch",
      layered: "one-place",
      closed: "pass-through",
      open: "skipped",
      ripple: "rippled",
      guard: "caught",
    });
    expect(THUMBNAIL_SCENE).toBe("layered");
  });
});
