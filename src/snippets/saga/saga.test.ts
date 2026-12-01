import { describe, expect, it } from "vitest";

import {
  ORDER_SAGA,
  runSaga,
  StepError,
  validateDefinition,
  type SagaState,
} from "@/snippets/saga/saga";

/** Participants that log each call and fail as told: a number fails that many times, then works. */
function participants(failures: Record<string, StepError | number> = {}) {
  const calls: string[] = [];
  const left = new Map(
    Object.entries(failures).flatMap(([name, f]) => (typeof f === "number" ? [[name, f]] : [])),
  );
  const names = ORDER_SAGA.steps.flatMap((step) => [
    step.name,
    ...(step.compensation ? [step.compensation] : []),
  ]);
  const handlers = Object.fromEntries(
    names.map((name) => [
      name,
      async (sagaId: string) => {
        calls.push(`${sagaId}:${name}`);
        const failure = failures[name];
        if (failure instanceof StepError) throw failure;
        const remaining = left.get(name) ?? 0;
        if (remaining > 0) {
          left.set(name, remaining - 1);
          throw new StepError(`${name} timed out`, true);
        }
      },
    ]),
  );
  return { calls, handlers };
}

function memoryStore() {
  const saved: SagaState[] = [];
  return { saved, save: async (_id: string, state: SagaState) => void saved.push(state) };
}

const declined = new StepError("card declined", false);

describe("runSaga", () => {
  it("runs every step once when nothing fails", async () => {
    const { calls, handlers } = participants();
    const state = await runSaga(ORDER_SAGA, handlers, "o-1", memoryStore());
    expect(state.status).toBe("completed");
    expect(calls).toEqual([
      "o-1:createOrder",
      "o-1:reserveStock",
      "o-1:chargePayment",
      "o-1:shipOrder",
      "o-1:approveOrder",
    ]);
  });

  it("compensates the committed steps newest first when a step refuses", async () => {
    const { calls, handlers } = participants({ chargePayment: declined });
    const state = await runSaga(ORDER_SAGA, handlers, "o-2", memoryStore());
    expect(state.status).toBe("compensated");
    expect(calls).toEqual([
      "o-2:createOrder",
      "o-2:reserveStock",
      "o-2:chargePayment",
      "o-2:releaseStock",
      "o-2:rejectOrder",
    ]);
  });

  it("undoes everything before the pivot when the pivot fails", async () => {
    const { calls, handlers } = participants({
      shipOrder: new StepError("address undeliverable", false),
    });
    const state = await runSaga(ORDER_SAGA, handlers, "o-3", memoryStore());
    expect(state.status).toBe("compensated");
    expect(calls.slice(4)).toEqual(["o-3:refundPayment", "o-3:releaseStock", "o-3:rejectOrder"]);
  });

  it("retries a transient error before compensating", async () => {
    const { calls, handlers } = participants({ reserveStock: 2 });
    const state = await runSaga(ORDER_SAGA, handlers, "o-4", memoryStore());
    expect(state.status).toBe("completed");
    expect(calls.filter((call) => call === "o-4:reserveStock")).toHaveLength(3);
  });

  it("never compensates after the pivot; a retriable step retries, then waits for a person", async () => {
    const ok = participants({ approveOrder: 3 });
    expect((await runSaga(ORDER_SAGA, ok.handlers, "o-5", memoryStore())).status).toBe("completed");
    const stuck = participants({ approveOrder: 4 });
    const state = await runSaga(ORDER_SAGA, stuck.handlers, "o-6", memoryStore());
    expect(state.status).toBe("stuck");
    expect(stuck.calls.some((call) => call.endsWith("refundPayment"))).toBe(false);
  });

  it("saves the state after every transition, so a restart can resume", async () => {
    const store = memoryStore();
    await runSaga(ORDER_SAGA, participants({ chargePayment: declined }).handlers, "o-7", store);
    expect(store.saved.map((s) => `${s.status}@${s.position}`)).toEqual([
      "running@0",
      "running@1",
      "running@2",
      "compensating@1",
      "compensating@0",
      "compensated@-1",
    ]);
  });
});

describe("validateDefinition", () => {
  it("accepts compensatable steps, one pivot, then retriable steps", () => {
    expect(() => validateDefinition(ORDER_SAGA)).not.toThrow();
  });

  it("rejects a compensatable step after the pivot and a second pivot", () => {
    const [create, reserve, , ship] = ORDER_SAGA.steps;
    if (!create || !reserve || !ship) throw new Error("ORDER_SAGA changed");
    expect(() => validateDefinition({ maxAttempts: 1, steps: [ship, reserve] })).toThrow();
    expect(() => validateDefinition({ maxAttempts: 1, steps: [create, ship, ship] })).toThrow();
    expect(() =>
      validateDefinition({ maxAttempts: 1, steps: [{ name: "x", kind: "compensatable" }] }),
    ).toThrow();
  });
});
