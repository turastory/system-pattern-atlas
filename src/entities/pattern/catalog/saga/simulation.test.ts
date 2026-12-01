import { describe, expect, it } from "vitest";

import {
  COORDINATIONS,
  DEFAULT_PARAMS,
  FAIL_POINTS,
  INITIAL_STOCK,
  outcomeTable,
  runScenario,
  stateAt,
  THUMBNAIL_SCENARIO,
  type FailPoint,
  type SimulationParams,
  type Trace,
} from "@/entities/pattern/catalog/saga/simulation";
import { ORDER_SAGA, runSaga, StepError } from "@/snippets/saga/saga";

const run = (overrides: Partial<SimulationParams> = {}) =>
  runScenario({ ...DEFAULT_PARAMS, ...overrides });

const actions = (trace: Trace) =>
  trace.events
    .filter((e) => e.kind !== "reply" && e.kind !== "read" && e.kind !== "end")
    .map((e) => `${e.at} ${e.kind} ${e.action ?? ""}`.trim());

describe("saga simulation", () => {
  it("pins the outcome of every fail point", () => {
    const table = outcomeTable(DEFAULT_PARAMS).map(({ failAt, outcome }) => [
      failAt,
      outcome.status,
      outcome.compensations.join(","),
      outcome.reader,
    ]);
    expect(table).toEqual([
      ["none", "completed", "", "clean"],
      ["reserveStock", "compensated", "rejectOrder", "clean"],
      ["chargePayment", "compensated", "releaseStock,rejectOrder", "dirty-read"],
      ["shipOrder", "compensated", "refundPayment,releaseStock,rejectOrder", "dirty-read"],
      ["approveOrder", "completed", "", "clean"],
    ]);
  });

  it("orchestration: shipOrder refuses and the compensations run newest first", () => {
    const trace = run();
    expect(actions(trace)).toEqual([
      "400 commit createOrder",
      "1200 commit reserveStock",
      "1400 other-reserve",
      "2000 commit chargePayment",
      "2800 refuse shipOrder",
      "3600 compensate refundPayment",
      "4400 compensate releaseStock",
      "5200 compensate rejectOrder",
    ]);
    expect(trace.endsAt).toBe(5600);
    expect(trace.final).toMatchObject({
      order: "REJECTED",
      payment: { charged: 50, refunded: 50 },
      shipped: false,
      stock: { available: 1, holds: [{ owner: "other-order", pending: false }] },
      saga: { status: "compensated" },
    });
  });

  it("orchestration sends a command and waits for the reply; choreography hops service to service", () => {
    const orchestrated = run();
    expect(orchestrated.events.filter((e) => e.kind === "reply")).toHaveLength(7);
    expect(orchestrated.events[0]).toMatchObject({ from: "orchestrator", to: "order" });

    const choreographed = run({ coordination: "choreography" });
    expect(choreographed.events.some((e) => e.kind === "reply")).toBe(false);
    expect(
      choreographed.events.filter((e) => e.action !== undefined).map((e) => `${e.from}>${e.to}`),
    ).toEqual([
      "client>order",
      "order>inventory",
      "inventory>payment",
      "payment>shipping",
      "shipping>payment",
      "payment>inventory",
      "inventory>order",
    ]);
    expect(choreographed.endsAt).toBe(2800);
  });

  it("a semantic release keeps the other order's unit; restoring the snapshot erases it", () => {
    expect(run().outcome.stockConsistent).toBe(true);
    const restored = run({ compensation: "restore-snapshot" });
    expect(restored.final.stock).toEqual({
      available: INITIAL_STOCK,
      holds: [{ owner: "other-order", pending: false }],
    });
    expect(restored.outcome.stockConsistent).toBe(false);
  });

  it("the reader sees a PLACED order that ends REJECTED, or PENDING under a semantic lock", () => {
    const trace = run();
    expect(trace.read).toMatchObject({ order: "PLACED", stock: { available: 0 } });
    expect(trace.outcome.reader).toBe("dirty-read");

    const locked = run({ countermeasure: "semantic-lock" });
    expect(locked.read.order).toBe("PENDING");
    expect(locked.read.stock.holds).toContainEqual({ owner: "saga", pending: true });
    expect(locked.outcome.reader).toBe("saw-pending");
  });

  it("retries a retriable step after the pivot and never compensates it", () => {
    const trace = run({ failAt: "approveOrder" });
    expect(actions(trace).slice(-3)).toEqual([
      "3600 transient-error approveOrder",
      "4800 transient-error approveOrder",
      "6000 commit approveOrder",
    ]);
    expect(trace.final.counters.retries).toBe(2);
    expect(trace.final.order).toBe("APPROVED");

    const stuck = run({ failAt: "approveOrder", maxAttempts: 1 });
    expect(stuck.outcome.status).toBe("stuck");
    expect(stuck.outcome.compensations).toEqual([]);
    expect(stuck.final.shipped).toBe(true);
  });

  it("the semantic lock clears when the saga completes", () => {
    const trace = run({ failAt: "none", countermeasure: "semantic-lock" });
    expect(trace.final.order).toBe("APPROVED");
    expect(trace.final.stock.holds).toContainEqual({ owner: "saga", pending: false });
  });

  it.each(COORDINATIONS.flatMap((c) => FAIL_POINTS.map((f) => [c, f] as const)))(
    "%s, fail at %s: the stage runs the same calls as the TypeScript runSaga",
    async (coordination, failAt: FailPoint) => {
      const trace = run({ coordination, failAt });
      const calls: string[] = [];
      let transient = 2;
      const handlers = Object.fromEntries(
        ORDER_SAGA.steps
          .flatMap((step) => [step.name, step.compensation ?? []].flat())
          .map((name) => [
            name,
            async () => {
              calls.push(name);
              if (name !== failAt) return;
              if (name !== "approveOrder") throw new StepError("refused", false);
              if (transient-- > 0) throw new StepError("timeout", true);
            },
          ]),
      );
      const state = await runSaga(ORDER_SAGA, handlers, "o-1", { save: async () => {} });
      expect(
        trace.events.flatMap((e) => (e.kind === "reply" || !e.action ? [] : [e.action])),
      ).toEqual(calls);
      expect(trace.outcome.status).toBe(state.status);
    },
  );

  it("a lost compensation reply resends it; only an idempotent participant runs it once", () => {
    const idempotent = run({ isCompensationReplyLost: true });
    expect(actions(idempotent).slice(5, 7)).toEqual([
      "3600 compensate refundPayment",
      "4800 duplicate refundPayment",
    ]);
    expect(idempotent.events.find((e) => e.lost)).toMatchObject({ kind: "reply", at: 4000 });
    expect(idempotent.final.payment).toEqual({ charged: 50, refunded: 50 });
    expect(idempotent.outcome).toMatchObject({ status: "compensated", paymentConsistent: true });

    const repeated = run({ isCompensationReplyLost: true, isIdempotent: false });
    expect(repeated.final.payment).toEqual({ charged: 50, refunded: 100 });
    expect(repeated.outcome.paymentConsistent).toBe(false);

    const choreographed = run({ coordination: "choreography", isCompensationReplyLost: true });
    expect(choreographed.events.find((e) => e.lost)).toMatchObject({
      kind: "compensate",
      action: "refundPayment",
    });
    expect(choreographed.events.find((e) => e.kind === "duplicate")).toMatchObject({
      from: "payment",
      to: "payment",
    });

    const gaveUp = run({ isCompensationReplyLost: true, maxAttempts: 0 });
    expect(gaveUp.outcome.status).toBe("stuck");
    expect(gaveUp.final.stock.holds).toContainEqual({ owner: "saga", pending: false });
  });

  it("is deterministic", () => {
    expect(run()).toEqual(run());
  });

  it("thumbnail: the reader's read and the end both fall inside the loop", () => {
    const [params] = THUMBNAIL_SCENARIO.runs;
    const trace = runScenario(params);
    expect(trace.endsAt).toBeLessThan(THUMBNAIL_SCENARIO.stillAtMs);
    expect(params.readAtMs).toBeLessThan(trace.endsAt);
    expect(stateAt(trace, THUMBNAIL_SCENARIO.stillAtMs).state.saga.status).toBe("compensated");
    expect(stateAt(trace, 0).state.order).toBe("none");
  });
});
