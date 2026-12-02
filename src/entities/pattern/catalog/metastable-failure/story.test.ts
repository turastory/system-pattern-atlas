import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/metastable-failure/copy";
import {
  scenePhase,
  statusText,
} from "@/entities/pattern/catalog/metastable-failure/MetastableScene";
import {
  replayScene,
  STORY,
  TRIGGER_AT_MS,
} from "@/entities/pattern/catalog/metastable-failure/story";

const sceneOf = (index: number) => {
  const chapter = STORY.ko[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return chapter.scene;
};

const at = (index: number, ms: number) => replayScene(sceneOf(index), ms);
const phaseAt = (index: number, ms: number) => {
  const { sim, operator } = at(index, ms);
  return scenePhase(sim, operator).kind;
};

/** The first half second at which the run counts as recovered, or null within its length. */
function recoveredAt(index: number): number | null {
  for (let ms = TRIGGER_AT_MS; ms <= sceneOf(index).runMs; ms += 500)
    if (phaseAt(index, ms) === "recovered") return ms;
  return null;
}

describe("metastable failure story", () => {
  it("ends each run the way its chapter says", () => {
    expect(STORY.ko.map((_, index) => phaseAt(index, sceneOf(index).runMs))).toEqual([
      "recovered",
      "stuck",
      "stuck",
      "recovered",
      "recovered",
      "recovered",
    ]);
  });

  it("recovers 7 s after the stop at 140/s, within 2 s with Codel, 12 s after a read-through flush", () => {
    expect(recoveredAt(0)).toBe(11_000);
    expect(recoveredAt(3)).toBe(6_000);
    expect(recoveredAt(4)).toBe(14_000);
  });

  it("sends more queries than the database serves while stuck at 280/s", () => {
    const { sim } = at(1, 10_000);
    expect(sim.rates().queries).toBeGreaterThan(300);
    expect(sim.rates().goodput).toBeLessThan(28);
  });

  it("stops a look-aside cache at 26%", () => {
    expect(at(2, 10_000).sim.cacheFill).toBe(0.264);
  });

  it("serves 280/s again after the 4 s cut", () => {
    expect(phaseAt(5, 12_000)).toBe("cut");
    const { sim } = at(5, 16_000);
    expect(sim.params.loadPerSecond).toBe(280);
    expect(phaseAt(5, 16_000)).toBe("recovered");
    expect(sim.rates().goodput).toBeGreaterThanOrEqual(280);
  });

  it("words the status as the detail stage does", () => {
    const { sim, operator } = at(1, 8_000);
    expect(statusText(scenePhase(sim, operator), COPY.en)).toMatch(/^4\.0s/);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.map((chapter) => chapter.scene),
    );
  });
});
