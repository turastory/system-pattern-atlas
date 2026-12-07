// Values copied from the recorded runs in evidence/verify/facade/results.tsv
// (research/verify/facade/run.sh, 2026-12-07, one machine, no Docker). The lab in
// research/verify/facade/lab has one shop module in five states: four order clients calling
// inventory, pricing, payment and shipping themselves ("direct") or one orders.Facade method
// ("facade"), each before and after the shipping API starts requiring a parcel weight, and
// "facade-grown", where the facade picked up methods for other screens. recordedRuns.test.ts
// checks every value against that file.

export type Variant = "direct" | "facade";

/** Lines a file gained and lost when the shipping API changed. */
export interface FileDiff {
  readonly file: string;
  readonly added: number;
  readonly removed: number;
}

export const RECORDED = {
  date: "2026-12-07",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  golangciLint: "2.15.0",
  /** The four order clients' non-test code, counted with go/parser. */
  shape: {
    directBefore: {
      imports: 16,
      calls: 32,
      facadeCalls: 0,
      lines: 144,
      tests: 12,
      callsPerClient: 8,
    },
    directAfter: {
      imports: 16,
      calls: 36,
      facadeCalls: 0,
      lines: 160,
      tests: 12,
      callsPerClient: 9,
    },
    facadeBefore: {
      imports: 0,
      calls: 0,
      facadeCalls: 4,
      lines: 20,
      tests: 3,
      methods: 1,
      facadeImports: 4,
    },
    facadeGrown: {
      imports: 0,
      calls: 0,
      facadeCalls: 4,
      lines: 20,
      tests: 3,
      methods: 5,
      facadeImports: 4,
    },
  },
  /** git diff --numstat between the before and after states. */
  change: {
    direct: [
      { file: "clients/admin/admin.go", added: 5, removed: 1 },
      { file: "clients/admin/admin_test.go", added: 3, removed: 1 },
      { file: "clients/mobile/mobile.go", added: 5, removed: 1 },
      { file: "clients/mobile/mobile_test.go", added: 3, removed: 1 },
      { file: "clients/subscription/subscription.go", added: 5, removed: 1 },
      { file: "clients/subscription/subscription_test.go", added: 3, removed: 1 },
      { file: "clients/web/web.go", added: 5, removed: 1 },
      { file: "clients/web/web_test.go", added: 3, removed: 1 },
      { file: "inventory/inventory.go", added: 6, removed: 1 },
      { file: "shipping/shipping.go", added: 16, removed: 3 },
    ],
    facade: [
      { file: "inventory/inventory.go", added: 6, removed: 1 },
      { file: "orders/orders.go", added: 5, removed: 1 },
      { file: "orders/orders_test.go", added: 3, removed: 1 },
      { file: "shipping/shipping.go", added: 16, removed: 3 },
    ],
  } satisfies Record<Variant, readonly FileDiff[]>,
  /** go list -deps ./clients/pricepreview: shop packages it depends on. */
  previewDeps: {
    directBefore: ["pricing"],
    facadeBefore: ["pricing"],
    facadeGrown: ["inventory", "orders", "payment", "pricing", "shipping"],
  },
  /** golangci-lint depguard with the page's golangci.yml. */
  depguard: {
    directBefore: { issues: 12, files: 4 },
    facadeBefore: { issues: 0, files: 0 },
    facadeAfter: { issues: 0, files: 0 },
    facadeGrown: { issues: 0, files: 0 },
  },
} as const;

/** The order clients, in the order the scenes draw them. */
export const CLIENTS = ["web", "mobile", "admin", "subscription"] as const;
export type Client = (typeof CLIENTS)[number];

/** The subsystems, in the order the scenes draw them. */
export const SUBSYSTEMS = ["inventory", "pricing", "payment", "shipping"] as const;

/** Methods of the grown facade, in the order they were added. */
export const GROWN_METHODS = [
  "PlaceOrder",
  "PreviewPrice",
  "StockLevel",
  "Refund",
  "CancelOrder",
] as const;

export const linesChanged = (diffs: readonly FileDiff[]): { added: number; removed: number } => ({
  added: diffs.reduce((sum, diff) => sum + diff.added, 0),
  removed: diffs.reduce((sum, diff) => sum + diff.removed, 0),
});
