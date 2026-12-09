import { describe, expect, it } from "vitest";

import {
  driftedKeys,
  eventAt,
  isRebuiltAt,
  isSyncedAt,
  replay,
  SCENE_RUN,
  worstServer,
} from "@/entities/pattern/catalog/snowflake-server/simulation";
import { BASE } from "@/snippets/snowflake-server/fleet";

describe("snowflake-server scenes", () => {
  it("draws 49 frames of 8 servers for every scene", () => {
    for (const strategy of Object.values(SCENE_RUN)) {
      const { frames } = replay(strategy);
      expect(frames).toHaveLength(BASE.events + 1);
      for (const f of frames) expect(f.masks).toHaveLength(BASE.servers);
    }
  });

  it("rebuilds each phoenix server once every 16 events and syncs every 4th", () => {
    for (let s = 0; s < BASE.servers; s++) {
      const at = Array.from({ length: BASE.events }, (_, t) => t).filter((t) =>
        isRebuiltAt("phoenix", t, s),
      );
      expect(at).toHaveLength(BASE.events / BASE.rebuildEvery);
    }
    expect(isRebuiltAt("hand", 0, 0)).toBe(false);
    expect(isSyncedAt("sync", 3)).toBe(true);
    expect(isSyncedAt("hand", 3)).toBe(false);
  });

  it("picks the hand-run server whose replacement differs the most", () => {
    const worst = worstServer();
    expect(worst).toEqual({ server: 7, differs: 5, unrecorded: 2 });
    expect(driftedKeys("hand", BASE.events, worst.server)).toBe(worst.differs);
  });

  it("maps loop time to an event and holds the last one", () => {
    expect(eventAt(0, 6_000)).toBe(0);
    expect(eventAt(6_000, 6_000)).toBe(BASE.events);
    expect(eventAt(9_000, 6_000)).toBe(BASE.events);
  });
});
