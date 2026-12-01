import { describe, expect, it } from "vitest";

import {
  BAD_MESSAGE,
  DEFAULT_PARAMS,
  FIX_AT_MS,
  MESSAGE_GROUP_ID,
  MESSAGES,
  runScenario,
  stateAt,
  STEP_MS,
  THUMBNAIL_SCENARIO,
  VISIBILITY_TIMEOUT_MS,
  type SimulationParams,
} from "@/entities/pattern/catalog/dead-letter-queue/simulation";
import {
  FifoQueue,
  pollOnce,
  type FailedAttempt,
} from "@/snippets/dead-letter-queue/deadLetterQueue";

const run = (change: Partial<SimulationParams>) => runScenario({ ...DEFAULT_PARAMS, ...change });

describe("dead-letter queue simulation", () => {
  it("blocks the message group until the fix when there is no redrive policy", () => {
    const trace = run({ redrivePolicy: false });
    expect(trace.outcome).toBe("in-order");
    expect(trace.final.processed).toEqual(MESSAGES);
    // m-3 is received every VisibilityTimeout and fails until the fix at step 18.
    const attempts = trace.events.filter((event) => event.body === BAD_MESSAGE);
    expect(attempts.map((event) => [event.at / STEP_MS, event.kind, event.receiveCount])).toEqual([
      [3, "failed", 1],
      [6, "failed", 2],
      [9, "failed", 3],
      [12, "failed", 4],
      [15, "failed", 5],
      [18, "processed", 6],
    ]);
    expect(trace.nextProcessedAt).toBe(FIX_AT_MS + STEP_MS);
    expect(trace.final.counters.emptyReceives).toBe(10);
  });

  it("moves m-3 to the dead-letter queue on the receive after maxReceiveCount, and the group flows", () => {
    const trace = run({ moveTask: false });
    expect(trace.outcome).toBe("parked");
    const moved = trace.events.find((event) => event.kind === "moved");
    expect(moved).toMatchObject({ at: 12 * STEP_MS, body: BAD_MESSAGE, receiveCount: 3 });
    expect(trace.nextProcessedAt).toBe(12 * STEP_MS);
    expect(trace.final.processed).toEqual(["m-1", "m-2", "m-4", "m-5", "m-6"]);
    expect(trace.final.deadLetter).toEqual([{ body: BAD_MESSAGE, source: "orders.fifo" }]);
    expect(trace.final.alarm).toBe(true);
  });

  it("moves sooner with a lower maxReceiveCount", () => {
    expect([1, 2, 3, 4, 5].map((n) => run({ maxReceiveCount: n }).nextProcessedAt)).toEqual(
      [6, 9, 12, 15, 18].map((step) => step * STEP_MS),
    );
  });

  it("sends a transient failure to the dead-letter queue when maxReceiveCount is too low", () => {
    const low = run({ failure: "transient", maxReceiveCount: 2, moveTask: false });
    expect(low.outcome).toBe("parked");
    const enough = run({ failure: "transient", maxReceiveCount: 3 });
    expect(enough.outcome).toBe("in-order");
    expect(enough.final.counters.moved).toBe(0);
  });

  it("redrives m-3 after the fix, behind the messages that overtook it", () => {
    const trace = run({});
    expect(trace.outcome).toBe("reordered");
    expect(trace.final.processed).toEqual(["m-1", "m-2", "m-4", "m-5", "m-6", "m-3"]);
    expect(
      trace.events.filter((event) => event.at === FIX_AT_MS).map((event) => event.kind),
    ).toEqual(["fix", "move-task", "processed"]);
    expect(trace.final.alarm).toBe(false);
  });

  it("raises the alarm the moment the message lands in the dead-letter queue", () => {
    const trace = run({ moveTask: false });
    const moved = trace.events.find((event) => event.kind === "moved");
    expect(stateAt(trace, (moved?.at ?? 0) - STEP_MS).state.alarm).toBe(false);
    expect(moved?.state.alarm).toBe(true);
    expect(moved?.state.deadLetterDepth).toBe(1);
  });

  it("reports how long the head of the queue has waited", () => {
    const trace = run({ redrivePolicy: false });
    expect(stateAt(trace, 15 * STEP_MS).state.oldestAgeMs).toBe(15 * STEP_MS);
    expect(trace.final.oldestAgeMs).toBe(0);
  });

  it("replays the thumbnail: the left lane is still stuck when the right one has drained", () => {
    const [left, right] = THUMBNAIL_SCENARIO.lanes.map((lane) => runScenario(lane));
    const still = THUMBNAIL_SCENARIO.stillAtMs;
    expect(stateAt(left!, still).state.processed).toEqual(["m-1", "m-2"]);
    expect(stateAt(right!, still).state.processed).toEqual(["m-1", "m-2", "m-4", "m-5", "m-6"]);
    expect(stateAt(right!, still).state.alarm).toBe(true);
    // The loop ends before the fix, so the left lane never unblocks on the card.
    expect(THUMBNAIL_SCENARIO.periodMs).toBeLessThanOrEqual(FIX_AT_MS);
    expect(stateAt(left!, THUMBNAIL_SCENARIO.periodMs - 1).state.processed).toHaveLength(2);
  });
});

/*
 * Cross-check: the consumer from the TypeScript example (pollOnce), run step by step against the
 * same queue model, processes the messages in the same order as the simulation.
 */
async function runExample(params: SimulationParams) {
  const dlq = new FifoQueue("orders-dlq.fifo", VISIBILITY_TIMEOUT_MS);
  const queue = new FifoQueue(
    "orders.fifo",
    VISIBILITY_TIMEOUT_MS,
    params.redrivePolicy
      ? { deadLetterTarget: dlq, maxReceiveCount: params.maxReceiveCount }
      : undefined,
  );
  for (const body of MESSAGES) queue.send(body, MESSAGE_GROUP_ID, 0);
  const processed: string[] = [];
  const failures: FailedAttempt[] = [];
  let fixed = false;
  let failuresOfBad = 0;
  const handle = (body: string) => {
    if (body === BAD_MESSAGE && !fixed) {
      failuresOfBad += 1;
      if (params.failure === "poison" || failuresOfBad <= 2)
        return Promise.reject(new Error("unknown currency: XYZ"));
    }
    processed.push(body);
    return Promise.resolve();
  };
  for (let t = STEP_MS; t <= 26 * STEP_MS && processed.length < MESSAGES.length; t += STEP_MS) {
    if (t === FIX_AT_MS) {
      fixed = true;
      if (params.moveTask) dlq.startMessageMoveTask(queue, t);
    }
    await pollOnce(queue, handle, t, (attempt) => failures.push(attempt));
  }
  return { processed, failures, parked: dlq.messages(26 * STEP_MS).map((m) => m.body) };
}

describe("dead-letter queue simulation against the TypeScript example", () => {
  const cases: Partial<SimulationParams>[] = [
    { redrivePolicy: false },
    { moveTask: false },
    {},
    { failure: "transient", maxReceiveCount: 2, moveTask: false },
    { failure: "transient", maxReceiveCount: 3 },
  ];
  it.each(cases)("%o ends the same", async (change) => {
    const params = { ...DEFAULT_PARAMS, ...change };
    const model = runScenario(params);
    const example = await runExample(params);
    expect(example.processed).toEqual(model.final.processed);
    expect(example.parked).toEqual(model.final.deadLetter.map((message) => message.body));
    expect(example.failures).toHaveLength(model.final.counters.failures);
  });
});
