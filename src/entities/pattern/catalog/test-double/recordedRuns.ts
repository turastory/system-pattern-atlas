// Values copied from the recorded runs in evidence/verify/test-double/results.tsv
// (research/verify/test-double/run.sh, 2026-12-08, one machine, no Docker). A constructed
// example: research/verify/test-double/lab has a wallet over an account store in three states.
// "v1": the store reads an unknown account as 0. "v2-drift": the store team makes Balance return
// ErrNotFound for an unknown account and updates the real FileStore, the in-memory Fake and the
// contract tests together; the wallet and its tests are unchanged. "v1-refactor": v1 with Transfer
// reading both balances before it writes, same behavior. recordedRuns.test.ts checks every value
// against that file.

export type State = "v1" | "v2-drift" | "v1-refactor";
/** The wallet test suites, by the double they use, and the store's contract tests. */
export type Suite = "contractfilestore" | "contractfake" | "mock" | "fake" | "real" | "generated";

export interface SuiteRun {
  readonly tests: number;
  /** Names of the failed tests, without the Test<Suite> prefix. */
  readonly failed: readonly string[];
}

const pass = (tests: number): SuiteRun => ({ tests, failed: [] });

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  mockery: "v3.9.2",
  runs: {
    v1: {
      contractfilestore: pass(3),
      contractfake: pass(3),
      mock: pass(5),
      fake: pass(5),
      real: pass(2),
      generated: pass(1),
    },
    "v2-drift": {
      contractfilestore: pass(3),
      contractfake: pass(3),
      mock: pass(5),
      fake: { tests: 5, failed: ["DepositNewAccount", "TransferToNewAccount"] },
      real: { tests: 2, failed: ["DepositNewAccount"] },
      generated: pass(1),
    },
    "v1-refactor": {
      contractfilestore: pass(3),
      contractfake: pass(3),
      mock: { tests: 5, failed: ["Transfer", "TransferInsufficient", "TransferToNewAccount"] },
      fake: pass(5),
      real: pass(2),
      generated: pass(1),
    },
  } satisfies Record<State, Record<Suite, SuiteRun>>,
  /** The first failure line of each failed test, as go test printed it. */
  why: {
    "v2-drift": {
      "fake/DepositNewAccount": "store: account not found",
      "fake/TransferToNewAccount": "store: account not found",
      "real/DepositNewAccount": "store: account not found",
    },
    "v1-refactor": {
      "mock/Transfer": "call 2: got Balance(lee), want SetBalance(kim, 700)",
      "mock/TransferInsufficient": "unexpected call Balance(lee)",
      "mock/TransferToNewAccount": "call 2: got Balance(park), want SetBalance(kim, 700)",
    },
  } as Record<string, Record<string, string>>,
  /** The mockery-generated StoreMock was byte-identical in all three states. */
  generatedMockSameInEveryState: true,
  /** git diff --numstat of each state against v1. */
  diff: {
    "v2-drift": [
      { file: "store/fake.go", added: 5, removed: 1 },
      { file: "store/store.go", added: 13, removed: 5 },
      { file: "store/storetest/contract.go", added: 4, removed: 4 },
    ],
    "v1-refactor": [{ file: "wallet/wallet.go", added: 4, removed: 4 }],
  },
} as const;

/**
 * The calls the mock in TestMockTransfer expects, in order (lab/v1/wallet/mock_test.go), and the
 * calls Transfer makes in v1 and after the refactor (lab/*\/wallet/wallet.go).
 */
export const TRANSFER_CALLS = {
  expected: ["Balance(kim)", "SetBalance(kim, 700)", "Balance(lee)", "SetBalance(lee, 500)"],
  v1: ["Balance(kim)", "SetBalance(kim, 700)", "Balance(lee)", "SetBalance(lee, 500)"],
  refactor: ["Balance(kim)", "Balance(lee)", "SetBalance(kim, 700)", "SetBalance(lee, 500)"],
} as const;

export function failedCount(state: State, suite: Suite): number {
  return RECORDED.runs[state][suite].failed.length;
}
