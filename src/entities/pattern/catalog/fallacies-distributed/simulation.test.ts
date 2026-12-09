import { describe, expect, it } from "vitest";

import {
  AXIS_MS,
  sceneCalls,
  tally,
} from "@/entities/pattern/catalog/fallacies-distributed/simulation";

describe("fallacies-distributed scenes", () => {
  it("completes every call on the lossless network", () => {
    expect(tally(sceneCalls("assume"))).toEqual({ ok: 5, waiting: 0, charges: 5 });
  });

  it("leaves the naive client waiting on a lost request and a lost reply", () => {
    const calls = sceneCalls("naive");
    expect(calls.map((c) => c.outcome)).toEqual(["ok", "ok", "hung", "ok", "hung"]);
    // The lost reply came after the charge; the lost request never reached the server.
    expect(calls.map((c) => c.charged)).toEqual([1, 1, 0, 1, 1]);
    expect(tally(calls)).toEqual({ ok: 3, waiting: 2, charges: 4 });
  });

  it("charges call 5 twice when the retrying client has no key", () => {
    const calls = sceneCalls("retry");
    expect(calls.map((c) => c.outcome)).toEqual(["ok", "ok", "ok", "ok", "ok"]);
    expect(calls.map((c) => c.attempts.length)).toEqual([1, 1, 2, 1, 2]);
    expect(calls.map((c) => c.charged)).toEqual([1, 1, 1, 1, 2]);
  });

  it("charges every call once with an idempotency key", () => {
    const calls = sceneCalls("idempotent");
    expect(calls.map((c) => c.attempts.length)).toEqual([1, 1, 2, 1, 2]);
    expect(tally(calls)).toEqual({ ok: 5, waiting: 0, charges: 5 });
  });

  it("fits every call on the scenes' time axis", () => {
    for (const scene of ["assume", "naive", "retry", "idempotent"] as const)
      for (const c of sceneCalls(scene)) expect(c.ms).toBeLessThan(AXIS_MS);
  });
});
