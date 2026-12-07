// Values copied from the recorded runs in evidence/verify/fail-fast/results.tsv
// (research/verify/fail-fast/run.sh, 2026-12-08, one machine, no Docker). The lab in
// research/verify/fail-fast/lab has a shop binary started with a webhook URL that has no scheme,
// an order pipeline fed a discount rate of 15 where a fraction is expected, a service with an
// optional metrics exporter that goes away for a while, and two packages linted with errcheck.
// recordedRuns.test.ts checks every value against that file.

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  golangciLint: "2.15.0",
  badUrl: "hooks.example.com/refund",
  /** The shop binary with REFUND_WEBHOOK_URL=hooks.example.com/refund. */
  startup: {
    /** net/url.Parse on the bad value. */
    urlParse: { err: "<nil>", scheme: "", host: "" },
    /** With -check: five runs, median time from exec to exit. */
    strict: {
      runs: 5,
      exit: 1,
      medianMs: 13,
      listened: false,
      namesVar: true,
      message:
        'config: REFUND_WEBHOOK_URL="hooks.example.com/refund": want an absolute http(s) URL with a host',
    },
    /** Without -check: /healthz answered, then 600 requests, one per trace second, 2% refunds. */
    lazy: {
      ready: true,
      requests: 600,
      ok: 591,
      failed: 9,
      refunds: 9,
      firstFail: 52,
      okBeforeFirst: 51,
      namesVar: false,
      failAt: [52, 111, 177, 277, 375, 447, 476, 519, 566],
      message: 'Post "hooks.example.com/refund": unsupported protocol scheme ""',
    },
  },
  /** 100 orders billed with DISCOUNT_RATE=15. */
  order: {
    nocheck: {
      billed: 0,
      panicked: true,
      configInStack: false,
      pricingInStack: false,
      namesVar: false,
      frames: ["order/tax.For", "order/invoice.Build"],
      message: "runtime error: index out of range [-1]",
    },
    clamp: { billed: 100, negative: 100, errors: 0, lowest: -3_570_000 },
    checked: {
      loaded: false,
      billed: 0,
      namesVar: true,
      message: 'DISCOUNT_RATE="15": want a fraction in [0, 1), such as 0.15 for 15%',
    },
  },
  /** 600 trace seconds; the exporter is closed from 120 to 300; flush every 10 s. */
  cost: {
    downFrom: 120,
    downUntil: 300,
    flushEvery: 10,
    dialError: "connect: connection refused",
    strict: {
      requests: 600,
      served: 420,
      failed: 180,
      availability: 70,
      flushErrors: 1,
      restarts: 18,
      stoppedAt: 120,
      backAt: 300,
    },
    tolerant: {
      requests: 600,
      served: 600,
      failed: 0,
      availability: 100,
      flushErrors: 18,
      restarts: 0,
    },
  },
  /** golangci-lint errcheck on lab/lint. */
  errcheck: {
    dropped: {
      exit: 1,
      calls: [
        "url.Parse",
        "strconv.ParseFloat",
        "os.ReadFile",
        "json.Unmarshal",
        "type-assertion",
        "os.Setenv",
      ],
    },
    checked: { exit: 0, calls: [] as readonly string[] },
    droppedDefaults: { exit: 1, calls: ["json.Unmarshal", "os.Setenv"] },
  },
} as const;

/** The layers the discount rate passes through, in the order the scenes draw them. */
export const LAYERS = ["config", "pricing", "invoice", "tax"] as const;
export type Layer = (typeof LAYERS)[number];
