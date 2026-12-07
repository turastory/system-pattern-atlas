import { describe, expect, it } from "vitest";

import {
  appFailures,
  atServer,
  outcomeOf,
  SCENES,
  serverFailures,
  sidecarStats,
  simulate,
  type SceneId,
} from "@/entities/pattern/catalog/service-mesh/simulation";

describe("service-mesh model", () => {
  it("pins the golden numbers of every scene", () => {
    const got = Object.fromEntries(
      (Object.keys(SCENES) as SceneId[]).map((id) => {
        const run = simulate(SCENES[id]);
        return [
          id,
          {
            atServer: atServer(run),
            serverFailures: serverFailures(run),
            appFailures: appFailures(run),
            stats: sidecarStats(run, run.attempts.length),
          },
        ];
      }),
    );
    expect(got).toEqual({
      library: {
        atServer: 11,
        serverFailures: 3,
        appFailures: 0,
        stats: { total: 11, retry: 3, retrySuccess: 2 },
      },
      sidecar: {
        atServer: 11,
        serverFailures: 3,
        appFailures: 0,
        stats: { total: 11, retry: 3, retrySuccess: 2 },
      },
      mtls: {
        atServer: 5,
        serverFailures: 1,
        appFailures: 0,
        stats: { total: 5, retry: 1, retrySuccess: 1 },
      },
      stats: {
        atServer: 11,
        serverFailures: 3,
        appFailures: 0,
        stats: { total: 11, retry: 3, retrySuccess: 2 },
      },
      amplify: {
        atServer: 18,
        serverFailures: 18,
        appFailures: 2,
        stats: { total: 18, retry: 16, retrySuccess: 0 },
      },
    });
  });

  it("ends every scene as its chapter says", () => {
    for (const id of Object.keys(SCENES) as SceneId[])
      expect(outcomeOf(id), id).not.toBe("unexpected");
  });

  it("marks the last attempt of each call with the app's result", () => {
    const run = simulate(SCENES.amplify);
    expect(run.attempts.filter((attempt) => attempt.last)).toHaveLength(2);
    expect(run.calls.map((call) => call.atServer)).toEqual([9, 9]);
  });
});
