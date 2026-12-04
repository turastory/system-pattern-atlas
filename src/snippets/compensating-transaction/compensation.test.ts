import { describe, expect, it } from "vitest";

import {
  backoffDelay,
  compensate,
  compensationKey,
  CompensationStuckError,
  pendingCompensations,
  type LogEntry,
} from "@/snippets/compensating-transaction/compensation";

const TRIP: readonly LogEntry[] = [
  { step: "flight", status: "started" },
  { step: "flight", status: "done" },
  { step: "hotel", status: "started" },
  { step: "hotel", status: "done" },
  { step: "car", status: "started" },
];

/** A hotel service that applies each idempotency key once, failing as told first. */
function services(script: { hotelErrors?: number; lostReplies?: number } = {}) {
  const applied = new Map<string, number>();
  const calls: string[] = [];
  const keys: string[] = [];
  let errors = script.hotelErrors ?? 0;
  let lost = script.lostReplies ?? 0;
  const handler = (step: string) => async (key: string) => {
    calls.push(step);
    if (step === "hotel" && errors > 0) {
      errors -= 1;
      throw new Error("503 from the hotel API");
    }
    keys.push(key);
    // The service applies a key once and answers a repeat with the earlier result.
    if (!applied.has(key)) applied.set(key, 1);
    if (step === "hotel" && lost > 0) {
      lost -= 1;
      throw new Error("timeout: the reply was lost");
    }
  };
  return {
    applied,
    calls,
    keys,
    handlers: { flight: handler("flight"), hotel: handler("hotel"), car: handler("car") },
  };
}

function store(initial: readonly LogEntry[]) {
  const log = [...initial];
  return { log, append: async (entry: LogEntry) => void log.push(entry) };
}

const noSleep = async () => {};

describe("pendingCompensations", () => {
  it("lists started and done steps newest first", () => {
    expect(pendingCompensations(TRIP)).toEqual(["car", "hotel", "flight"]);
  });

  it("leaves out a step that timed out when only done steps count", () => {
    expect(pendingCompensations(TRIP, { includeStarted: false })).toEqual(["hotel", "flight"]);
  });

  it("skips refused and already compensated steps", () => {
    expect(
      pendingCompensations([
        ...TRIP.slice(0, 4),
        { step: "car", status: "failed" },
        { step: "hotel", status: "compensated" },
      ]),
    ).toEqual(["flight"]);
  });
});

describe("compensate", () => {
  it("undoes newest first and logs each one", async () => {
    const { calls, handlers } = services();
    const { log, append } = store(TRIP);
    const done = await compensate({ workflowId: "trip-7", log, append, handlers, sleep: noSleep });
    expect(done).toEqual(["car", "hotel", "flight"]);
    expect(calls).toEqual(["car", "hotel", "flight"]);
    expect(log.slice(TRIP.length).map((entry) => entry.step)).toEqual(["car", "hotel", "flight"]);
  });

  it("retries a failing compensation until it succeeds, with a capped backoff", async () => {
    const { calls, handlers } = services({ hotelErrors: 3 });
    const waits: number[] = [];
    const { log, append } = store(TRIP);
    await compensate({
      workflowId: "trip-7",
      log,
      append,
      handlers,
      backoff: { initialMs: 400, maxMs: 1_000 },
      sleep: async (ms) => void waits.push(ms),
    });
    expect(calls.filter((step) => step === "hotel")).toHaveLength(4);
    expect(waits).toEqual([400, 800, 1_000]);
  });

  it("sends the same key again after a lost reply, so the hotel cancels once", async () => {
    const { applied, keys, handlers } = services({ lostReplies: 1 });
    const { log, append } = store(TRIP);
    await compensate({ workflowId: "trip-7", log, append, handlers, sleep: noSleep });
    const hotelKey = compensationKey("trip-7", "hotel");
    expect(keys.filter((key) => key === hotelKey)).toHaveLength(2);
    expect(applied.get(hotelKey)).toBe(1);
  });

  it("resumes from the log after a restart without repeating finished work", async () => {
    const { calls, handlers } = services();
    const { log, append } = store([
      ...TRIP,
      { step: "car", status: "compensated" },
      { step: "hotel", status: "compensated" },
    ]);
    await compensate({ workflowId: "trip-7", log, append, handlers, sleep: noSleep });
    expect(calls).toEqual(["flight"]);
  });

  it("runs independent compensations at once", async () => {
    const started: string[] = [];
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const slow = (step: string) => async () => {
      started.push(step);
      await gate;
    };
    const { log, append } = store(TRIP.slice(0, 4));
    const run = compensate({
      workflowId: "trip-7",
      log,
      append,
      handlers: { flight: slow("flight"), hotel: slow("hotel") },
      parallel: true,
    });
    await Promise.resolve();
    expect(started).toEqual(["hotel", "flight"]);
    release();
    await run;
  });

  it("stops for a person on an error retrying can't fix", async () => {
    const { log, append } = store(TRIP.slice(0, 2));
    const failure = compensate({
      workflowId: "trip-7",
      log,
      append,
      handlers: {
        flight: async () => {
          throw new Error("card closed");
        },
      },
      isRetryable: () => false,
    });
    await expect(failure).rejects.toBeInstanceOf(CompensationStuckError);
    expect(log.some((entry) => entry.status === "compensated")).toBe(false);
  });

  it("doubles the wait up to the cap", () => {
    expect([1, 2, 3, 4].map((n) => backoffDelay(n, { initialMs: 400, maxMs: 2_000 }))).toEqual([
      400, 800, 1_600, 2_000,
    ]);
  });
});
