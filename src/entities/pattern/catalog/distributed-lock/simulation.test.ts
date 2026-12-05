import { describe, expect, it } from "vitest";

import {
  keyOwner,
  LOCK_RUNS,
  overlaps,
  recorded,
  runTimeAt,
  SCENE_TIMING,
  THUMBNAIL_END_MS,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/distributed-lock/simulation";

const holds = (id: keyof typeof LOCK_RUNS) =>
  LOCK_RUNS[id].spans.filter((span) => span.kind === "hold");

describe("distributed-lock scenes", () => {
  it("keeps the lock with no expiry after its holder dies", () => {
    const nx = LOCK_RUNS.nx;
    expect(
      nx.marks.filter((mark) => mark.lane === "B").every((mark) => mark.text.startsWith("nil")),
    ).toBe(true);
    expect(nx.marks.filter((mark) => mark.lane === "B")).toHaveLength(10);
    expect(recorded(nx.run, "final_pttl").value).toBe("-1");
    expect(nx.spans.some((span) => span.lane === "redis" && span.stale)).toBe(true);
    expect(overlaps(nx)).toEqual([]);
  });

  it("lets a stopped holder's DEL remove the next holder's lock", () => {
    const del = LOCK_RUNS.del;
    expect(recorded(del.run, "release", "A").value).toBe("1");
    expect(recorded(del.run, "release", "B").value).toBe("0");
    const [, b, c] = holds("del");
    expect(c!.from).toBeLessThan(b!.to);
    expect(overlaps(del)).toHaveLength(2);
    expect(del.spans.filter((span) => span.kind === "key").map((span) => span.label)).toEqual([
      "A",
      "B",
      "C",
    ]);
  });

  it("keeps B's lock when A releases with the script, but A and B still overlap", () => {
    const lua = LOCK_RUNS.lua;
    expect(recorded(lua.run, "release", "A").value).toBe("0");
    expect(recorded(lua.run, "release", "B").value).toBe("1");
    const [, b, c] = holds("lua");
    expect(c!.from).toBeGreaterThan(b!.to);
    expect(overlaps(lua)).toHaveLength(1);
    expect(lua.endMs).toBeGreaterThan(c!.to);
  });

  it("gives B the lock on a promoted replica the write never reached", () => {
    const run = LOCK_RUNS.failover.run;
    expect(recorded(run, "acquired", "A").value).toBe("OK");
    expect(recorded(run, "key", "replica").value).toBe("none");
    expect(recorded(run, "acquired", "B").value).toBe("OK");
    expect(overlaps(LOCK_RUNS.failover)).toHaveLength(1);
  });

  it("lets a stopped Redlock holder overwrite the next holder's write", () => {
    const run = LOCK_RUNS.redlock.run;
    expect(recorded(run, "acquired", "A").note).toContain("votes 4/5");
    expect(recorded(run, "acquired", "B").note).toContain("votes 4/5");
    expect(recorded(run, "write", "B").tMs).toBeLessThan(recorded(run, "write", "A").tMs);
    expect(recorded(run, "final_doc").value).toBe("A");
    expect(keyOwner("none 2/5, B 2/5")).toEqual({ owner: "none", label: "none" });
    expect(keyOwner("A 4/5")).toEqual({ owner: "A", label: "4/5" });
  });

  it("refuses the older token at the store", () => {
    const run = LOCK_RUNS.fenced.run;
    expect(Number(recorded(run, "acquired", "B").value)).toBeGreaterThan(
      Number(recorded(run, "acquired", "A").value),
    );
    expect(recorded(run, "write", "A").value).toBe("0");
    expect(recorded(run, "final_doc").value).toBe("B");
    expect(LOCK_RUNS.fenced.outcome).toBe("safe");
  });

  it("plays each run over the loop and ends the thumbnail after the overlap", () => {
    const scene = LOCK_RUNS.lua;
    expect(runTimeAt(scene, 0)).toBe(0);
    expect(runTimeAt(scene, SCENE_TIMING.playMs + 500)).toBe(scene.endMs);
    expect(THUMBNAIL_SCENE).toBe("lua");
    const [overlap] = overlaps(LOCK_RUNS[THUMBNAIL_SCENE]);
    expect(overlap!.to).toBeLessThan(THUMBNAIL_END_MS);
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeGreaterThan(THUMBNAIL_SCENARIO.playMs);
    for (const run of Object.values(LOCK_RUNS))
      for (const span of run.spans)
        expect(span.to, `${run.id} ${span.kind}`).toBeGreaterThanOrEqual(span.from);
  });
});
