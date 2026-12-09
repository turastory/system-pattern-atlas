// Values copied from the recorded runs in evidence/verify/shared-database/results.tsv
// (research/verify/shared-database/run.sh, 2026-12-09). Local runs on one machine, an Apple M4
// Pro: the site snippet's shared-schema.sql and customerApi.ts on SQLite 3.53.4 (node:sqlite in
// Node.js 24.21.0 inside vitest), and the snippet's schema-domain linter under go test.
// recordedRuns.test.ts checks every value against that file.

export const RECORDED = {
  date: "2026-12-09",
  sqlite: "3.53.4",
  node: "v24.21.0",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  data: { customers: 200, orders: 1_000 },
  /** ALTER TABLE customers RENAME COLUMN email TO email_address. */
  rename: { queries: 7, failed: 3, otherTeamsFailed: 2, error: "no such column: c.email" },
  /** credit_limit from INTEGER cents to TEXT decimal under the same name. */
  typeChange: {
    failed: 0,
    changed: 3,
    otherTeamsChanged: 2,
    bigAccountsBefore: 101,
    bigAccountsAfter: 134,
  },
  creditCheck: { customer: 5, limitCents: 95_000, cents: 250_000, rowsBefore: 0, rowsAfter: 1 },
  /** INSERT INTO orders while the customer team's BEGIN IMMEDIATE transaction is open. */
  lock: { attempts: 20, busyShared: 20, busyPerService: 0, waitMs: 58.8 },
  perService: { receipts: 1_000, creditChecks: 200, migrations: 2, failed: 0, changed: 0 },
  lint: {
    queries: 7,
    crossTeam: 4,
    names: ["order.receipt", "order.credit_check", "billing.dunning", "billing.big_accounts"],
  },
} as const;
