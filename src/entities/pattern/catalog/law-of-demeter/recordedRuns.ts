// Values copied from the recorded runs in evidence/verify/law-of-demeter/results.tsv
// (research/verify/law-of-demeter/run.sh, 2026-12-08, one machine, no Docker). The lab in
// research/verify/law-of-demeter/lab has one shop module in four states. Five clients read a
// customer's address from an order: in "ask" they walk o.Customer().Address().City(); in "tell"
// they call one method on the order (o.ShipCity()), which asks its customer. "-before" has one
// address per customer; "-after" splits it into shipping and billing. recordedRuns.test.ts checks
// every value against that file.

export type Variant = "ask" | "tell";

/** Lines a file gained and lost when the address was split. */
export interface FileDiff {
  readonly file: string;
  readonly added: number;
  readonly removed: number;
}

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  eslintVersion: "10.15.0",
  /** go/ast counts of the clients' and the order package's non-test code. */
  shape: {
    askBefore: {
      chains: 13,
      chains3: 11,
      chainFiles: 5,
      clientLines: 43,
      orderLines: 36,
      orderMethods: 2,
      customerMethods: 2,
      orderForwarders: 0,
      customerForwarders: 0,
    },
    tellBefore: {
      chains: 0,
      chains3: 0,
      chainFiles: 0,
      clientLines: 43,
      orderLines: 51,
      orderMethods: 10,
      customerMethods: 9,
      orderForwarders: 9,
      customerForwarders: 8,
    },
  },
  /** git diff --numstat between the before and after states. */
  change: {
    ask: [
      { file: "clients/delivery/delivery.go", added: 2, removed: 2 },
      { file: "clients/fraud/fraud.go", added: 1, removed: 1 },
      { file: "clients/invoice/invoice.go", added: 3, removed: 3 },
      { file: "clients/invoice/invoice_test.go", added: 1, removed: 1 },
      { file: "clients/label/label.go", added: 2, removed: 2 },
      { file: "clients/tax/tax.go", added: 1, removed: 1 },
      { file: "clients/tax/tax_test.go", added: 1, removed: 1 },
      { file: "order/customer.go", added: 11, removed: 7 },
      { file: "order/sample.go", added: 2, removed: 1 },
    ],
    tell: [
      { file: "clients/invoice/invoice_test.go", added: 1, removed: 1 },
      { file: "clients/tax/tax_test.go", added: 1, removed: 1 },
      { file: "order/customer.go", added: 15, removed: 14 },
      { file: "order/sample.go", added: 2, removed: 1 },
    ],
  } satisfies Record<Variant, readonly FileDiff[]>,
  /** go build -gcflags=-e with the split order package and the clients as they were. */
  broken: {
    ask: { errors: 9, files: 5 },
    tell: { errors: 0, files: 0 },
  } satisfies Record<Variant, { errors: number; files: number }>,
  /** ESLint reports from the page's demeter.eslint.ts on lab/ts and on the page's example. */
  eslint: { ask: 12, builder: 3, getters: 0, example: 0 },
} as const;

/** The clients, in the order the scenes draw them, with the address each one needs. */
export const CLIENTS = [
  { name: "label", uses: "shipping" },
  { name: "invoice", uses: "billing" },
  { name: "tax", uses: "billing" },
  { name: "delivery", uses: "shipping" },
  { name: "fraud", uses: "billing" },
] as const;
export type Client = (typeof CLIENTS)[number]["name"];

/** Chains per client in ask-before, read from the lab sources (label.go has 4, and so on). */
export const CHAINS_PER_CLIENT: Record<Client, number> = {
  label: 4,
  invoice: 4,
  tax: 2,
  delivery: 2,
  fraud: 1,
};

/** Forwarding methods tell-before added to Order, in the order the scene lists them. */
export const ORDER_FORWARDERS = [
  "CustomerName",
  "ShipStreet",
  "ShipCity",
  "ShipZip",
  "ShipCountry",
  "BillStreet",
  "BillCity",
  "BillZip",
  "BillCountry",
] as const;

export const linesChanged = (diffs: readonly FileDiff[]): { added: number; removed: number } => ({
  added: diffs.reduce((sum, diff) => sum + diff.added, 0),
  removed: diffs.reduce((sum, diff) => sum + diff.removed, 0),
});
