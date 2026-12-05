import { describe, expect, it } from "vitest";

import {
  grantsShown,
  LOCK_SCENES,
  runTimeAt,
  SCENE_TIMING,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
  TOKEN_SOURCES,
} from "@/entities/pattern/catalog/fencing-token/simulation";

describe("fencing-token scenes", () => {
  it("stops A before B takes the lock and lets A write last", () => {
    for (const scene of Object.values(LOCK_SCENES)) {
      const [a, b] = scene.clients;
      expect(a.stopped, scene.id).toBeDefined();
      expect(b.stopped).toBeUndefined();
      expect(a.acquiredAt).toBeLessThan(b.acquiredAt);
      expect(b.acquiredAt).toBeLessThan(a.stopped!.to);
      expect(Number(b.token)).toBeGreaterThan(Number(a.token));
      expect(b.write.at).toBeLessThan(a.write.at);
      expect(b.write.applied).toBe(true);
      expect(scene.endMs).toBeGreaterThan(a.write.at);
    }
  });

  it("pins each store's outcome", () => {
    expect(LOCK_SCENES.plain.clients[0].write).toMatchObject({ result: "UPDATE 1", applied: true });
    expect(LOCK_SCENES.plain.finalBody).toBe("A");
    expect(LOCK_SCENES.fenced.clients[0].write).toMatchObject({ result: "false", applied: false });
    expect(LOCK_SCENES.fenced).toMatchObject({ finalBody: "B", finalFence: "7" });
    expect(LOCK_SCENES.file).toMatchObject({ finalBody: "A", finalFence: "10" });
    expect(LOCK_SCENES.file.clients[1].token).toBe("11");
    expect(LOCK_SCENES.txn.clients[0].write).toMatchObject({ result: "failed", applied: false });
    expect(LOCK_SCENES.txn.finalBody).toBe("B");
  });

  it("lists tokens that grow in each source, with the refused grant in between", () => {
    for (const source of TOKEN_SOURCES) {
      const tokens = source.grants.flatMap((grant) => (grant.token ? [Number(grant.token)] : []));
      expect(tokens.length, source.id).toBeGreaterThanOrEqual(2);
      expect(tokens).toEqual(tokens.toSorted((x, y) => x - y));
    }
    const pg = TOKEN_SOURCES.find((source) => source.id === "pg")!;
    expect(pg.grants.map((grant) => grant.token)).toEqual(["1", undefined, "3"]);
  });

  it("plays the run over the loop and reveals the grants step by step", () => {
    const scene = LOCK_SCENES.fenced;
    expect(runTimeAt(scene, 0)).toBe(0);
    expect(runTimeAt(scene, SCENE_TIMING.playMs + 500)).toBe(scene.endMs);
    expect(grantsShown(0)).toBe(0);
    expect(grantsShown(SCENE_TIMING.playMs)).toBe(3);
  });

  it("ends the thumbnail on the refused write", () => {
    const scene = LOCK_SCENES[THUMBNAIL_SCENE];
    const still = runTimeAt(scene, THUMBNAIL_SCENARIO.stillAtMs, THUMBNAIL_SCENARIO.playMs);
    expect(still).toBeGreaterThanOrEqual(scene.clients[0].write.at);
    expect(scene.clients[0].write.applied).toBe(false);
  });
});
