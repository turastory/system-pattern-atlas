// Values copied from the recorded runs in evidence/verify/microservices/results.tsv
// (research/verify/microservices/run.sh, 2026-12-07). One Go program on one machine, no
// containers: the same order flow (reserve stock, then charge) as one process with one SQLite
// transaction, and split into order, inventory and payment services over loopback HTTP, each
// service with its own SQLite database. recordedRuns.test.ts checks every value against that file.

export interface SlowRow {
  readonly orders: number;
  readonly failed: number;
  readonly totalMs: number;
  readonly maxMs: number;
  readonly paymentCalls: number;
  readonly charged: number;
}

export interface TxRow {
  readonly orders: number;
  readonly placed: number;
  readonly reserved: number;
  readonly charged: number;
  readonly leaked: number;
}

export const RECORDED = {
  date: "2026-12-07",
  go: "go1.26.0",
  sqlite: "modernc.org/sqlite@v1.64.0",
  golangciLint: "2.15.0",
  /** 2,000 sequential orders after 200 not counted. */
  latency: {
    monolith: { p50Us: 11, p99Us: 26, networkCalls: 0 },
    services: { p50Us: 114, p99Us: 268, networkCalls: 4000, callsPerOrder: 2 },
  },
  /** Payment's port closed: every order fails at once with connection refused. */
  down: { orders: 20, failed: 20, totalMs: 0, error: "connection_refused" },
  /** Payment takes 2 s per charge and finishes it even after the caller gave up. */
  slow: {
    noTimeout: { orders: 5, failed: 0, totalMs: 10006, maxMs: 2002, paymentCalls: 5, charged: 5 },
    timeout300: {
      orders: 20,
      failed: 20,
      totalMs: 6021,
      maxMs: 302,
      paymentCalls: 20,
      charged: 20,
    },
    breaker: { orders: 20, failed: 20, totalMs: 920, maxMs: 302, paymentCalls: 3, charged: 3 },
  } satisfies Record<string, SlowRow>,
  /** 1,000 orders; the lab's issuer declines every fifth (200). */
  tx: {
    monolith: { orders: 1000, placed: 800, reserved: 800, charged: 800, leaked: 0 },
    noCompensation: { orders: 1000, placed: 800, reserved: 1000, charged: 800, leaked: 200 },
    saga: { orders: 1000, placed: 800, reserved: 800, charged: 800, leaked: 0 },
    sagaCrash: { orders: 1000, placed: 780, reserved: 800, charged: 780, leaked: 20 },
  } satisfies Record<string, TxRow>,
  crashed: 20,
  /** Lab packages each binary links (go list -deps). */
  deps: { monolith: 3, "order-svc": 1, "inventory-svc": 1, "payment-svc": 1 },
  /** Binaries whose sha256 changed after one line in payment/payment.go changed. */
  deployChanged: {
    monolith: true,
    "order-svc": false,
    "inventory-svc": false,
    "payment-svc": true,
  },
  depguardShortcut: {
    issues: 1,
    message: "import 'example.com/shop/payment' is not allowed from list 'order'",
  },
} as const;

export type Binary = keyof typeof RECORDED.deps;
export const BINARIES = ["monolith", "order-svc", "inventory-svc", "payment-svc"] as const;
