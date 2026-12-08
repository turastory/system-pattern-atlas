// Values copied from the recorded runs in evidence/verify/mutation-testing/results.tsv
// (research/verify/mutation-testing/run.sh, 2026-12-08, one machine, no Docker). A constructed
// example: lab/src/cart.ts with a weak suite (every line runs, loose assertions) and a strong
// suite (exact values, both sides of each boundary), run with StrykerJS and the config in
// src/snippets/mutation-testing/stryker.config.json. recordedRuns.test.ts checks every value
// against that file.

export type Suite = "weak" | "strong";
export type MutantStatus = "Killed" | "Survived" | "Ignored";

export interface MutantRecord {
  readonly line: number;
  readonly mutator: string;
  readonly status: MutantStatus;
}

/** Lines of lab/src/cart.ts that have mutants, by line number. */
export const CODE_LINES: Readonly<Record<number, string>> = {
  13: "export function subtotal(lines: readonly Line[]): number {",
  15: "for (const line of lines) {",
  16: "if (line.qty <= 0) continue;",
  17: "sum += line.price * line.qty;",
  22: "export function shippingFee(amount: number, isMember: boolean): number {",
  23: "if (amount >= FREE_SHIPPING_MIN) return 0;",
  27: "export function applyCoupon(amount: number, rate: number): number {",
  28: "if (rate < 0 || rate > MAX_COUPON_RATE) {",
  29: "throw new RangeError(`coupon rate ${rate} is out of range`);",
  31: "return Math.round(amount * (1 - rate));",
  34: "export function total(lines: readonly Line[], isMember: boolean, couponRate = 0): number {",
  36: "return discounted + shippingFee(discounted, isMember);",
};

export const RECORDED = {
  date: "2026-12-08",
  node: "v24.21.0",
  cpu: "Apple M4 Pro",
  vitest: "5.1.2",
  strykerVersion: "10.1.1",
  /** thresholds.break in stryker.config.json. */
  thresholdBreak: 75,
  tests: { weak: 4, strong: 5 },
  coverage: {
    weak: { lines: 100, statements: 100, branches: 100, functions: 100 },
    strong: { lines: 100, statements: 100, branches: 100, functions: 100 },
  },
  /** Median wall time of three plain vitest runs. */
  vitestMs: { weak: 699, strong: 690 },
  stryker: {
    weak: {
      mutants: 29,
      killed: 20,
      survived: 9,
      score: 68.97,
      exit: 1,
      ms: 2528,
      testsPerMutant: 1.24,
    },
    strong: {
      mutants: 29,
      killed: 28,
      survived: 1,
      score: 96.55,
      exit: 0,
      ms: 2912,
      testsPerMutant: 1.17,
    },
  },
  /** A second run of the strong work copy with nothing changed (incremental: true). */
  incremental: { reused: 29, total: 29, ms: 1885 },
  /** cart.ts with "// Stryker disable next-line EqualityOperator" above the qty check. */
  ignored: {
    mutants: 29,
    killed: 27,
    survived: 0,
    ignored: 2,
    score: 100,
    exit: 0,
  },
  mutants: {
    weak: [
      { line: 13, mutator: "BlockStatement", status: "Killed" },
      { line: 15, mutator: "BlockStatement", status: "Killed" },
      { line: 16, mutator: "ConditionalExpression", status: "Killed" },
      { line: 16, mutator: "ConditionalExpression", status: "Survived" },
      { line: 16, mutator: "EqualityOperator", status: "Killed" },
      { line: 16, mutator: "EqualityOperator", status: "Survived" },
      { line: 17, mutator: "AssignmentOperator", status: "Killed" },
      { line: 17, mutator: "ArithmeticOperator", status: "Survived" },
      { line: 22, mutator: "BlockStatement", status: "Killed" },
      { line: 23, mutator: "ConditionalExpression", status: "Killed" },
      { line: 23, mutator: "ConditionalExpression", status: "Killed" },
      { line: 23, mutator: "EqualityOperator", status: "Killed" },
      { line: 23, mutator: "EqualityOperator", status: "Survived" },
      { line: 27, mutator: "BlockStatement", status: "Killed" },
      { line: 28, mutator: "ConditionalExpression", status: "Killed" },
      { line: 28, mutator: "ConditionalExpression", status: "Killed" },
      { line: 28, mutator: "ConditionalExpression", status: "Survived" },
      { line: 28, mutator: "EqualityOperator", status: "Killed" },
      { line: 28, mutator: "EqualityOperator", status: "Survived" },
      { line: 28, mutator: "LogicalOperator", status: "Killed" },
      { line: 28, mutator: "ConditionalExpression", status: "Killed" },
      { line: 28, mutator: "EqualityOperator", status: "Killed" },
      { line: 28, mutator: "EqualityOperator", status: "Survived" },
      { line: 28, mutator: "BlockStatement", status: "Killed" },
      { line: 29, mutator: "StringLiteral", status: "Survived" },
      { line: 31, mutator: "ArithmeticOperator", status: "Killed" },
      { line: 31, mutator: "ArithmeticOperator", status: "Killed" },
      { line: 34, mutator: "BlockStatement", status: "Killed" },
      { line: 36, mutator: "ArithmeticOperator", status: "Survived" },
    ],
    strong: [
      { line: 13, mutator: "BlockStatement", status: "Killed" },
      { line: 15, mutator: "BlockStatement", status: "Killed" },
      { line: 16, mutator: "ConditionalExpression", status: "Killed" },
      { line: 16, mutator: "ConditionalExpression", status: "Killed" },
      { line: 16, mutator: "EqualityOperator", status: "Killed" },
      { line: 16, mutator: "EqualityOperator", status: "Survived" },
      { line: 17, mutator: "AssignmentOperator", status: "Killed" },
      { line: 17, mutator: "ArithmeticOperator", status: "Killed" },
      { line: 22, mutator: "BlockStatement", status: "Killed" },
      { line: 23, mutator: "ConditionalExpression", status: "Killed" },
      { line: 23, mutator: "ConditionalExpression", status: "Killed" },
      { line: 23, mutator: "EqualityOperator", status: "Killed" },
      { line: 23, mutator: "EqualityOperator", status: "Killed" },
      { line: 27, mutator: "BlockStatement", status: "Killed" },
      { line: 28, mutator: "ConditionalExpression", status: "Killed" },
      { line: 28, mutator: "ConditionalExpression", status: "Killed" },
      { line: 28, mutator: "ConditionalExpression", status: "Killed" },
      { line: 28, mutator: "EqualityOperator", status: "Killed" },
      { line: 28, mutator: "EqualityOperator", status: "Killed" },
      { line: 28, mutator: "LogicalOperator", status: "Killed" },
      { line: 28, mutator: "ConditionalExpression", status: "Killed" },
      { line: 28, mutator: "EqualityOperator", status: "Killed" },
      { line: 28, mutator: "EqualityOperator", status: "Killed" },
      { line: 28, mutator: "BlockStatement", status: "Killed" },
      { line: 29, mutator: "StringLiteral", status: "Killed" },
      { line: 31, mutator: "ArithmeticOperator", status: "Killed" },
      { line: 31, mutator: "ArithmeticOperator", status: "Killed" },
      { line: 34, mutator: "BlockStatement", status: "Killed" },
      { line: 36, mutator: "ArithmeticOperator", status: "Killed" },
    ],
  } satisfies Record<Suite, readonly MutantRecord[]>,
} as const;
