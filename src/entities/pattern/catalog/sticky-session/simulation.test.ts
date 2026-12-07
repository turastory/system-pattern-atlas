import { describe, expect, it } from "vitest";

import {
  callsBy,
  existingUsersOn,
  homeOf,
  outcomeOf,
  SCENES,
  sessionsAt,
  simulate,
  unauthorized,
  usersWith401,
  userIp,
  NAT_IP,
  type SceneId,
} from "@/entities/pattern/catalog/sticky-session/simulation";

describe("sticky-session model", () => {
  it("pins the golden numbers of every scene", () => {
    const got = Object.fromEntries(
      (Object.keys(SCENES) as SceneId[]).map((id) => {
        const run = simulate(SCENES[id]);
        return [id, { steps: run.steps.length, by: callsBy(run), u401: unauthorized(run) }];
      }),
    );
    expect(got).toEqual({
      none: { steps: 36, by: { a: 9, b: 9, c: 9 }, u401: 21 },
      cookie: { steps: 36, by: { a: 9, b: 9, c: 9 }, u401: 0 },
      nat: { steps: 36, by: { a: 6, b: 0, c: 21 }, u401: 0 },
      remove: { steps: 57, by: { a: 17, b: 19, c: 9 }, u401: 3 },
      add: { steps: 63, by: { a: 15, b: 17, c: 17, d: 2 }, u401: 0 },
      store: { steps: 54, by: { a: 18, b: 18, c: 9 }, u401: 0 },
    });
  });

  it("ends every scene as its chapter says", () => {
    for (const id of Object.keys(SCENES) as SceneId[])
      expect(outcomeOf(id), id).not.toBe("unexpected");
  });

  it("puts the first users behind one NAT address", () => {
    expect(userIp(SCENES.nat, 0)).toBe(NAT_IP);
    expect(userIp(SCENES.nat, 6)).not.toBe(NAT_IP);
  });

  it("drops c's sessions at the event and keeps the others", () => {
    const run = simulate(SCENES.remove);
    const before = sessionsAt(run, run.eventAt ?? 0);
    expect(before).toEqual({ a: 3, b: 3, c: 3 });
    const after = sessionsAt(run, (run.eventAt ?? 0) + 1);
    expect(after.c).toBe(0);
    expect(usersWith401(run, 2)).toBe(3);
    expect(sessionsAt(run, run.steps.length)).toEqual({ a: 4, b: 5, c: 0 });
  });

  it("leaves existing users where they are when d is added", () => {
    const run = simulate(SCENES.add);
    expect(existingUsersOn(run, "d")).toBe(0);
    for (let user = 0; user < run.scenario.users; user++)
      expect(homeOf(run, user, run.steps.length)).toBe(homeOf(run, user, run.eventAt ?? 0));
  });
});
