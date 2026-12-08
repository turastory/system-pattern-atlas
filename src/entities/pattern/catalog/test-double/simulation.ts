/*
 * The scenes replay the recorded runs (recordedRuns.ts) of a constructed example: a wallet over
 * an account store, tested with a hand-written mock, the store team's in-memory fake, the real
 * file store and a mockery-generated stub. Nothing here is random; test cells light up one at a
 * time in the order they are drawn, red when the test failed.
 *
 * Thumbnail scenario (THUMBNAIL): the store changes what Balance means for an unknown account
 * (v2-drift). Three rows of test cells light up: the mock suite stays 5 of 5 green, the real-store
 * suite turns 1 of 2 red and the fake suite 2 of 5 red. The viewer should notice that only the
 * tests that use the mock missed the break.
 */
import {
  RECORDED,
  TRANSFER_CALLS,
  type State,
  type Suite,
} from "@/entities/pattern/catalog/test-double/recordedRuns";

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "seam" | "kinds" | "mock" | "drift" | "fake" | "refactor";

/** Test names per suite in the lab, in file order (the Test<Suite> prefix dropped). */
export const TEST_NAMES: Record<Suite, readonly string[]> = {
  contractfilestore: [
    "reads_back_what_it_wrote",
    "unknown_account_reads_as_zero",
    "rejects_a_negative_balance",
  ],
  contractfake: [
    "reads_back_what_it_wrote",
    "unknown_account_reads_as_zero",
    "rejects_a_negative_balance",
  ],
  mock: [
    "DepositExisting",
    "DepositNewAccount",
    "Transfer",
    "TransferInsufficient",
    "TransferToNewAccount",
  ],
  fake: [
    "DepositExisting",
    "DepositNewAccount",
    "Transfer",
    "TransferInsufficient",
    "TransferToNewAccount",
  ],
  real: ["DepositNewAccount", "Transfer"],
  generated: ["DepositNewAccount"],
};

export interface Cell {
  readonly name: string;
  readonly failed: boolean;
}

/** One suite's tests in a state, each marked failed or passed. */
export function cellsOf(state: State, suite: Suite): readonly Cell[] {
  const failed = new Set<string>(RECORDED.runs[state][suite].failed);
  return TEST_NAMES[suite].map((name) => ({ name, failed: failed.has(name) }));
}

export type Kind = "dummy" | "stub" | "spy" | "mock" | "fake";
export const KINDS: readonly Kind[] = ["dummy", "stub", "spy", "mock", "fake"];

/** The double of each kind in the lab's wallet tests. */
export const LAB_DOUBLE: Record<Kind, string> = {
  dummy: "dummyAudit",
  stub: "StoreMock.BalanceFunc",
  spy: "spyNotifier",
  mock: "mockStore",
  fake: "store.Fake",
};

/** Suites per scene that draws a grid, top to bottom. */
export const GRID: Record<"drift" | "fake" | "refactor", { state: State; suites: Suite[] }> = {
  drift: { state: "v2-drift", suites: ["mock", "generated", "real"] },
  fake: { state: "v2-drift", suites: ["contractfilestore", "contractfake", "fake"] },
  refactor: { state: "v1-refactor", suites: ["mock", "fake", "real"] },
};

const failedIn = (state: State, suite: Suite) => RECORDED.runs[state][suite].failed.length;

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  switch (scene) {
    case "seam":
      return ok(
        (["mock", "fake", "real", "generated"] as const).every(
          (suite) => failedIn("v1", suite) === 0,
        ),
      );
    case "kinds":
      return ok(KINDS.length === 5);
    case "mock":
      return ok(
        TRANSFER_CALLS.v1.every((call, i) => call === TRANSFER_CALLS.expected[i]) &&
          failedIn("v1", "mock") === 0,
      );
    case "drift":
      return ok(
        failedIn("v2-drift", "mock") === 0 &&
          failedIn("v2-drift", "generated") === 0 &&
          failedIn("v2-drift", "real") > 0 &&
          RECORDED.generatedMockSameInEveryState,
      );
    case "fake":
      return ok(
        failedIn("v2-drift", "contractfilestore") === 0 &&
          failedIn("v2-drift", "contractfake") === 0 &&
          failedIn("v2-drift", "fake") > 0,
      );
    case "refactor":
      return ok(
        failedIn("v1-refactor", "mock") > 0 &&
          failedIn("v1-refactor", "fake") === 0 &&
          failedIn("v1-refactor", "real") === 0,
      );
  }
}
