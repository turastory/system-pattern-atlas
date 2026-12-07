import { callThrough, RETRY_ON_5XX, type RetryPolicy } from "@/snippets/service-mesh/meshRetry";

/*
 * Thumbnail scenario (the "sidecar" scene below):
 * - Start: front calls back through two sidecars; back answers 503 now and then.
 * - Event: a 503 comes back to front's sidecar, which sends the attempt again.
 * - Notice: back sees the failures, front's app never does.
 */

/**
 * Fixed runs of the page's TypeScript example (snippets/service-mesh/meshRetry.ts): `calls` calls
 * from the front app, retried by the app and, with sidecars, by front's sidecar. back answers
 * each attempt that reaches it from a fixed list: FLAKY fails one attempt in five, DOWN always.
 */

/** back's answers, in order, for the flaky scenes: 4 of 20 are 503. */
export const FLAKY: readonly number[] = [
  200, 503, 200, 200, 200, 200, 503, 503, 200, 200, 200, 200, 200, 503, 200, 200, 200, 200, 200,
  200,
];

export interface MeshScenario {
  readonly sidecars: boolean;
  readonly appRetries: number;
  readonly sidecarRetries: number;
  readonly server: "flaky" | "down";
  readonly calls: number;
  /** A caller without a certificate tries back's sidecar first (and is refused). */
  readonly intruder?: boolean;
  readonly mtls?: boolean;
  readonly stats?: boolean;
}

export interface Attempt {
  readonly call: number;
  /** back's answer to this attempt. */
  readonly status: number;
  /** The call ends with this attempt; `callStatus` is what the app finally got. */
  readonly last: boolean;
  readonly callStatus: number;
}

export interface MeshRun {
  readonly scenario: MeshScenario;
  readonly attempts: readonly Attempt[];
  readonly calls: readonly { readonly status: number; readonly atServer: number }[];
}

const policy = (numRetries: number): RetryPolicy => ({ numRetries, retryOn: RETRY_ON_5XX });

export function simulate(scenario: MeshScenario): MeshRun {
  const layers = [policy(scenario.appRetries)];
  if (scenario.sidecars) layers.push(policy(scenario.sidecarRetries));
  let next = 0;
  const attempts: Omit<Attempt, "last" | "callStatus">[] = [];
  const calls: { status: number; atServer: number }[] = [];
  for (let call = 0; call < scenario.calls; call++) {
    const result = callThrough(layers, () => {
      const status = scenario.server === "down" ? 503 : (FLAKY[next++ % FLAKY.length] ?? 200);
      attempts.push({ call, status });
      return status;
    });
    calls.push({ status: result.status, atServer: result.atServer });
  }
  return {
    scenario,
    calls,
    attempts: attempts.map((attempt, index) => ({
      ...attempt,
      last: attempts[index + 1]?.call !== attempt.call,
      callStatus: calls[attempt.call]?.status ?? 0,
    })),
  };
}

/** Calls the app saw fail, after every retry. */
export const appFailures = (run: MeshRun) => run.calls.filter((call) => call.status !== 200).length;

/** Attempts back received. */
export const atServer = (run: MeshRun) => run.attempts.length;

/** back's failed answers. */
export const serverFailures = (run: MeshRun) =>
  run.attempts.filter((attempt) => attempt.status !== 200).length;

/** Envoy-style counters of front's sidecar, from the attempts done so far. */
export function sidecarStats(run: MeshRun, done: number) {
  const shown = run.attempts.slice(0, done);
  const finished = shown.filter((attempt) => attempt.last);
  return {
    total: shown.length,
    retry: shown.length - new Set(shown.map((attempt) => attempt.call)).size,
    retrySuccess: finished.filter(
      (attempt) => attempt.callStatus === 200 && (run.calls[attempt.call]?.atServer ?? 1) > 1,
    ).length,
  };
}

/* ---------- Scenes ---------- */

export const SCENES = {
  library: { sidecars: false, appRetries: 2, sidecarRetries: 0, server: "flaky", calls: 8 },
  sidecar: { sidecars: true, appRetries: 0, sidecarRetries: 2, server: "flaky", calls: 8 },
  mtls: {
    sidecars: true,
    appRetries: 0,
    sidecarRetries: 2,
    server: "flaky",
    calls: 4,
    intruder: true,
    mtls: true,
  },
  stats: {
    sidecars: true,
    appRetries: 0,
    sidecarRetries: 2,
    server: "flaky",
    calls: 8,
    mtls: true,
    stats: true,
  },
  amplify: {
    sidecars: true,
    appRetries: 2,
    sidecarRetries: 2,
    server: "down",
    calls: 2,
    mtls: true,
  },
} as const satisfies Record<string, MeshScenario>;

export type SceneId = keyof typeof SCENES;

export type Outcome = "app-retried" | "hidden" | "refused" | "counted" | "amplified";

/** How each scene ends, as its chapter tells it. */
export function outcomeOf(
  id: SceneId,
  run: MeshRun = simulate(SCENES[id]),
): Outcome | "unexpected" {
  switch (id) {
    case "library":
      return serverFailures(run) > 0 && appFailures(run) === 0 ? "app-retried" : "unexpected";
    case "sidecar":
      return serverFailures(run) > 0 && appFailures(run) === 0 ? "hidden" : "unexpected";
    case "mtls":
      return appFailures(run) === 0 ? "refused" : "unexpected";
    case "stats":
      return sidecarStats(run, run.attempts.length).retry > 0 ? "counted" : "unexpected";
    case "amplify":
      return run.calls.every((call) => call.atServer === 9) ? "amplified" : "unexpected";
  }
}

export const THUMBNAIL_SCENE: SceneId = "sidecar";
