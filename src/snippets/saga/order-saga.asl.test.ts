import { describe, expect, it } from "vitest";

import definition from "@/snippets/saga/order-saga.asl.json";
import { next, ORDER_SAGA, start } from "@/snippets/saga/saga";

/*
 * research/verify/saga/run.sh validates this file with asl-validator (the Amazon States Language
 * JSON schema). This test checks the field names against the Step Functions docs and that the
 * state machine takes the same paths as the TypeScript orchestrator (ORDER_SAGA).
 *
 * Field names (read 2026-12-01):
 * - Task: https://docs.aws.amazon.com/step-functions/latest/dg/state-task.html
 * - Fail: https://docs.aws.amazon.com/step-functions/latest/dg/state-fail.html
 * - Retrier and catcher: https://docs.aws.amazon.com/step-functions/latest/dg/concepts-error-handling.html
 */
const COMMON = ["Type", "Comment", "QueryLanguage", "InputPath", "OutputPath", "Next", "End"];
const ALLOWED: Record<string, readonly string[]> = {
  Task: [
    ...COMMON,
    "Resource",
    "Parameters",
    "ResultPath",
    "ResultSelector",
    "Retry",
    "Catch",
    "TimeoutSeconds",
    "TimeoutSecondsPath",
    "HeartbeatSeconds",
    "HeartbeatSecondsPath",
    "Credentials",
    "Assign",
  ],
  Fail: ["Type", "Comment", "Error", "ErrorPath", "Cause", "CausePath"],
  Succeed: ["Type", "Comment", "QueryLanguage", "InputPath", "OutputPath"],
};
const RETRIER = [
  "ErrorEquals",
  "IntervalSeconds",
  "MaxAttempts",
  "BackoffRate",
  "MaxDelaySeconds",
  "JitterStrategy",
  "Comment",
];
const CATCHER = ["ErrorEquals", "Next", "ResultPath", "Comment", "Assign", "Output"];

interface Retrier {
  readonly ErrorEquals: readonly string[];
  readonly MaxAttempts?: number;
}
interface State {
  readonly Type: string;
  readonly Next?: string;
  readonly Retry?: readonly Retrier[];
  readonly Catch?: readonly { readonly ErrorEquals: readonly string[]; readonly Next: string }[];
}
const states = definition.States as Record<string, State & Record<string, unknown>>;

const stateName = (step: string) => step.charAt(0).toUpperCase() + step.slice(1);

/** Walks the state machine: `failing` refuses with a business error; every other task succeeds. */
function walk(failing: string | undefined): string[] {
  const path: string[] = [];
  let name: string | undefined = definition.StartAt;
  while (name) {
    path.push(name);
    const state: State | undefined = states[name];
    if (!state) throw new Error(`no state ${name}`);
    name = name === failing ? state.Catch?.at(-1)?.Next : state.Next;
  }
  return path;
}

/** The same run on the TypeScript orchestrator, as state names. */
function orchestrate(failing: string | undefined): string[] {
  const path: string[] = [];
  let { state, command } = start(ORDER_SAGA);
  while (command.type !== "end") {
    const name = stateName(command.type === "invoke" ? command.step : command.compensation);
    path.push(name);
    ({ state, command } = next(ORDER_SAGA, state, { ok: name !== failing, retryable: false }));
  }
  path.push(state.status === "completed" ? "OrderApproved" : "OrderFailed");
  return path;
}

describe("order-saga.asl.json", () => {
  it("uses only documented field names", () => {
    const unknown: string[] = [];
    for (const [name, state] of Object.entries(states)) {
      const allowed = ALLOWED[state.Type] ?? [];
      for (const key of Object.keys(state))
        if (!allowed.includes(key)) unknown.push(`${name}.${key}`);
      for (const retrier of state.Retry ?? [])
        for (const key of Object.keys(retrier))
          if (!RETRIER.includes(key)) unknown.push(`${name}.Retry.${key}`);
      for (const catcher of state.Catch ?? [])
        for (const key of Object.keys(catcher))
          if (!CATCHER.includes(key)) unknown.push(`${name}.Catch.${key}`);
    }
    expect(unknown).toEqual([]);
  });

  it("has a task for every step and compensation of ORDER_SAGA", () => {
    const names = ORDER_SAGA.steps.flatMap((step) => [step.name, step.compensation ?? []].flat());
    for (const name of names) expect(states[stateName(name)]?.Type).toBe("Task");
  });

  it.each([undefined, "CreateOrder", "ReserveStock", "ChargePayment", "ShipOrder"])(
    "takes the same path as the orchestrator when %s refuses",
    (failing) => {
      expect(walk(failing)).toEqual(orchestrate(failing));
    },
  );

  it("keeps States.ALL alone and last in every Catch and Retry", () => {
    for (const state of Object.values(states)) {
      for (const list of [state.Retry ?? [], state.Catch ?? []]) {
        list.forEach((entry, index) => {
          if (entry.ErrorEquals.includes("States.ALL")) {
            expect(entry.ErrorEquals).toEqual(["States.ALL"]);
            expect(index).toBe(list.length - 1);
          }
        });
      }
    }
  });

  it("retries only transient errors before the pivot, and every error after it", () => {
    for (const step of ORDER_SAGA.steps) {
      const retry = states[stateName(step.name)]?.Retry ?? [];
      expect(retry.at(-1)?.MaxAttempts).toBe(ORDER_SAGA.maxAttempts);
      const all = retry.some((r) => r.ErrorEquals.includes("States.ALL"));
      expect(all).toBe(step.kind === "retriable");
    }
  });
});
