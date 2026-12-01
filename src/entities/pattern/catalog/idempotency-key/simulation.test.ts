import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  flightPosition,
  runScenario,
  SCENARIOS,
  stateAt,
  THUMBNAIL_SCENARIO,
  type Outcome,
  type Scenario,
  type SimulationParams,
  type Trace,
} from "@/entities/pattern/catalog/idempotency-key/simulation";
import { MemoryIdempotencyStore } from "@/snippets/idempotency-key/fakes";
import {
  handleIdempotent,
  type IdempotentResponse,
  type StoredResponse,
} from "@/snippets/idempotency-key/idempotencyKey";

const run = (
  scenario: Scenario,
  idempotencyKey: boolean,
  overrides: Partial<SimulationParams> = {},
) => runScenario({ ...DEFAULT_PARAMS, scenario, idempotencyKey, ...overrides });

const kinds = (trace: Trace) =>
  trace.events.map(
    (e) => `${e.at} ${e.actor}:${e.kind}#${e.attempt}${e.status ? `=${e.status}` : ""}`,
  );

describe("idempotency key simulation", () => {
  // The golden table: every scenario with the default parameters, without and with a key.
  const GOLDEN: Record<Scenario, { without: [Outcome, number]; with: [Outcome, number] }> = {
    "lost-response": { without: ["charged-twice", 2], with: ["charged-once", 1] },
    "concurrent-retry": { without: ["charged-twice", 2], with: ["charged-once", 1] },
    "changed-payload": { without: ["charged-twice", 2], with: ["rejected", 1] },
    "late-retry": { without: ["charged-twice", 2], with: ["charged-twice", 2] },
  };

  it.each(SCENARIOS)("pins the outcome of %s", (scenario) => {
    const summary = (trace: Trace) => [trace.outcome, trace.final.charges];
    expect(summary(run(scenario, false))).toEqual(GOLDEN[scenario].without);
    expect(summary(run(scenario, true))).toEqual(GOLDEN[scenario].with);
  });

  it("lost response: without a key the retry charges again", () => {
    expect(kinds(run("lost-response", false))).toEqual([
      "0 client:send#1",
      "100 server:arrive#1",
      "400 server:charge#1",
      "400 server:respond#1=201",
      "500 client:lost#1=201",
      "1000 client:timeout#1",
      "1500 client:send#2",
      "1600 server:arrive#2",
      "1900 server:charge#2",
      "1900 server:respond#2=201",
      "2000 client:receive#2=201",
    ]);
  });

  it("lost response: with a key the retry gets the stored 201", () => {
    const trace = run("lost-response", true);
    expect(kinds(trace).slice(-4)).toEqual([
      "1600 server:arrive#2",
      "1600 db:replay#2",
      "1600 server:respond#2=201",
      "1700 client:receive#2=201",
    ]);
    expect(trace.final).toMatchObject({ lastStatus: 201, lastReplayed: true, keyRow: "stored" });
  });

  it("concurrent retry: 409 while the first runs, then the stored response", () => {
    const trace = run("concurrent-retry", true);
    expect(kinds(trace)).toEqual([
      "0 client:send#1",
      "100 server:arrive#1",
      "100 db:claim#1",
      "1000 client:timeout#1",
      "1500 client:send#2",
      "1600 server:arrive#2",
      "1600 db:conflict#2",
      "1600 server:respond#2=409",
      "1700 client:receive#2=409",
      "2200 server:charge#1",
      "2200 db:store#1",
      "2200 server:respond#1=201",
      "2200 client:send#3",
      "2300 client:ignored#1=201", // the client stopped waiting for attempt 1
      "2300 server:arrive#3",
      "2300 db:replay#3",
      "2300 server:respond#3=201",
      "2400 client:receive#3=201",
    ]);
    expect(stateAt(trace, 1650).state.keyRow).toBe("locked");
  });

  it("concurrent retry without a key: two charges run at the same time", () => {
    const trace = run("concurrent-retry", false);
    const charges = trace.events.filter((e) => e.kind === "charge").map((e) => [e.at, e.attempt]);
    expect(charges).toEqual([
      [1900, 2],
      [2200, 1],
    ]);
  });

  it("changed payload: 422 and no second charge", () => {
    const trace = run("changed-payload", true);
    expect(trace.events.some((e) => e.kind === "mismatch")).toBe(true);
    expect(trace.final).toMatchObject({ charges: 1, lastStatus: 422 });
  });

  it("late retry: a key kept longer than the retry window still protects it", () => {
    expect(run("late-retry", true).events.some((e) => e.kind === "expired")).toBe(true);
    // The retry arrives at 5100 ms: retention must exceed that.
    expect(run("late-retry", true, { retentionMs: 5000 }).outcome).toBe("charged-twice");
    expect(run("late-retry", true, { retentionMs: 5200 }).outcome).toBe("charged-once");
  });

  it("stops after maxAttempts", () => {
    const trace = run("lost-response", true, { maxAttempts: 1 });
    expect(trace.outcome).toBe("gave-up");
    expect(trace.final.charges).toBe(1);
  });

  it("tracks requests and responses in flight", () => {
    const trace = run("lost-response", true);
    const at450 = stateAt(trace, 450).state.inFlight;
    expect(at450).toEqual([
      { attempt: 1, direction: "response", sentAt: 400, arrivesAt: 500, status: 201, lost: true },
    ]);
    expect(flightPosition(at450[0]!, 450)).toBeCloseTo(0.5);
    expect(stateAt(trace, 2000).state.inFlight).toEqual([]);
    expect(stateAt(trace, -1).index).toBe(-1);
  });

  it("replays the thumbnail runs: two charges without a key, one with", () => {
    const [without, withKey] = THUMBNAIL_SCENARIO.runs.map(runScenario);
    expect(without?.final.charges).toBe(2);
    expect(withKey?.final).toMatchObject({ charges: 1, lastReplayed: true });
    for (const trace of [without, withKey]) {
      expect(trace?.endsAt).toBeLessThanOrEqual(THUMBNAIL_SCENARIO.stillAtMs);
    }
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeLessThan(THUMBNAIL_SCENARIO.periodMs);
  });
});

/* ---------- Cross-check: the TypeScript example gives the server the same answers ---------- */

/**
 * Replays the requests the model's server received through handleIdempotent on the in-memory
 * store, at the same times, and finishes each charge when the model does.
 */
async function runExample(trace: Trace, params: SimulationParams) {
  let now = 0;
  const store = new MemoryIdempotencyStore(() => now);
  const options = { retentionMs: params.retentionMs, lockTimeoutMs: 60_000 };
  const finishers = new Map<number, () => void>();
  const results = new Map<number, Promise<IdempotentResponse>>();
  let charges = 0;
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  for (const event of trace.events) {
    now = event.at;
    if (event.kind === "arrive") {
      const fingerprint =
        params.scenario === "changed-payload" && event.attempt > 1 ? "amount=9900" : "amount=4200";
      const execute = () =>
        new Promise<StoredResponse>((resolve) => {
          finishers.set(event.attempt, () => {
            charges += 1;
            resolve({ status: 201, body: "pay_1" });
          });
        });
      results.set(
        event.attempt,
        handleIdempotent(
          store,
          { scope: "acct_1", key: "k-1", fingerprint },
          execute,
          options,
          () => now,
        ),
      );
      await settle();
    }
    if (event.kind === "charge") {
      finishers.get(event.attempt)?.();
      await settle();
    }
  }
  const statuses = new Map<number, number>();
  for (const [attempt, result] of results) statuses.set(attempt, (await result).status);
  return { charges, statuses };
}

describe("the model agrees with the TypeScript example", () => {
  const cases = SCENARIOS.map((scenario) => [scenario] as const);

  it.each(cases)("%s with a key", async (scenario) => {
    const params = { ...DEFAULT_PARAMS, scenario, idempotencyKey: true };
    const trace = runScenario(params);
    const example = await runExample(trace, params);
    const modelStatuses = new Map(
      trace.events.filter((e) => e.kind === "respond").map((e) => [e.attempt, e.status]),
    );
    expect(example.charges).toBe(trace.final.charges);
    expect(Object.fromEntries(example.statuses)).toEqual(Object.fromEntries(modelStatuses));
  });
});
