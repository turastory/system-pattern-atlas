import { describe, expect, it } from "vitest";

import {
  lastFrame,
  outcomeOf,
  passes,
  queries,
  SCENES,
  simulate,
} from "@/entities/pattern/catalog/cqrs/simulation";

describe("cqrs model", () => {
  it("pins the golden numbers of every scene", () => {
    const got = Object.fromEntries(
      SCENES.map((id) => {
        const run = simulate(id);
        const end = lastFrame(run);
        return [
          id,
          {
            frames: run.frames.length,
            log: end.log,
            checkpoint: end.checkpoint,
            rows: end.readRows,
            touched: end.rowsTouched,
            queries: queries(run).join(),
            passes: passes(run),
          },
        ];
      }),
    );
    expect(got).toEqual({
      join: { frames: 5, log: 0, checkpoint: 0, rows: 0, touched: 15, queries: "", passes: 0 },
      inline: { frames: 3, log: 4, checkpoint: 4, rows: 4, touched: 0, queries: "true", passes: 0 },
      async: {
        frames: 5,
        log: 4,
        checkpoint: 4,
        rows: 4,
        touched: 0,
        queries: "false,true",
        passes: 1,
      },
      wait: { frames: 5, log: 4, checkpoint: 4, rows: 4, touched: 0, queries: "true", passes: 1 },
      rebuild: { frames: 5, log: 8, checkpoint: 8, rows: 8, touched: 0, queries: "", passes: 3 },
    });
  });

  it("ends every scene as its chapter says", () => {
    for (const id of SCENES) expect(outcomeOf(id), id).not.toBe("unexpected");
  });

  it("shows the stale read with the orders the read model still had", () => {
    const stale = simulate("async").frames.find(
      (frame) => frame.caption.kind === "query" && !frame.caption.visible,
    );
    expect(stale?.caption).toEqual({ kind: "query", visible: false, orders: 3 });
    expect(stale?.checkpoint).toBe(3);
    expect(stale?.log).toBe(4);
  });

  it("waits for the command's position before it reads", () => {
    const waiting = simulate("wait").frames.find((frame) => frame.caption.kind === "wait");
    expect(waiting?.caption).toEqual({ kind: "wait", position: 4, checkpoint: 3 });
  });
});
