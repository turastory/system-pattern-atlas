import { describe, expect, it } from "vitest";

import {
  currentBalance,
  eventsRead,
  lastFrame,
  naiveBalance,
  outcomeOf,
  SCENES,
  simulate,
} from "@/entities/pattern/catalog/event-sourcing/simulation";

describe("event-sourcing model", () => {
  it("pins the golden numbers of every scene", () => {
    const got = Object.fromEntries(
      SCENES.map((id) => {
        const run = simulate(id);
        const end = lastFrame(run);
        return [
          id,
          {
            frames: run.frames.length,
            stored: end.tape.length,
            read: eventsRead(run),
            balance: end.state?.balance ?? end.row,
          },
        ];
      }),
    );
    expect(got).toEqual({
      overwrite: { frames: 5, stored: 0, read: 0, balance: 50 },
      replay: { frames: 9, stored: 4, read: 4, balance: 75 },
      temporal: { frames: 4, stored: 4, read: 3, balance: 70 },
      snapshot: { frames: 4, stored: 10, read: 2, balance: 30 },
      conflict: { frames: 6, stored: 2, read: 0, balance: 30 },
      upcast: { frames: 11, stored: 5, read: 5, balance: 50 },
    });
  });

  it("ends every scene as its chapter says", () => {
    for (const id of SCENES) expect(outcomeOf(id), id).not.toBe("unexpected");
  });

  it("reads v1 events as 0 without the upcaster", () => {
    const run = simulate("upcast");
    expect(naiveBalance(run)).toBe(20);
    expect(currentBalance(run)).toBe(50);
    expect(run.frames[5]?.misread).toEqual([1, 2, 3]);
    expect(lastFrame(run).misread).toEqual([]);
  });

  it("rejects the stale writer with the versions it expected and found", () => {
    const captions = simulate("conflict").frames.map((frame) => frame.caption);
    expect(captions).toContainEqual({ kind: "conflict", who: "B", expected: 1, actual: 2 });
    expect(captions.at(-1)).toEqual({ kind: "insufficient", who: "B", balance: 30 });
  });

  it("starts the snapshot scene's load from the latest snapshot", () => {
    const run = simulate("snapshot");
    expect(lastFrame(run).snapshots).toEqual([4, 8]);
    expect(run.frames[1]?.caption).toEqual({ kind: "snapshot", version: 8, balance: 24 });
  });
});
