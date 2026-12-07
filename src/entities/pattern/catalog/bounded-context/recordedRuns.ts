// Values copied from the recorded runs in evidence/verify/bounded-context/results.tsv
// (research/verify/bounded-context/run.sh, 2026-12-07). The TypeScript compiler, run in process
// on the two variants of research/verify/bounded-context/lab before and after the same changes:
// "shared" has one Customer model for billing and shipping, "contexts" gives each its own model
// and translates the customers context's event at the boundary. recordedRuns.test.ts checks
// every value against that file.

export type Variant = "shared" | "contexts";
export type Change = "addresses" | "rename";

/** Compiler errors per file after a change; files with none are left out. */
export type ErrorsByFile = Readonly<Record<string, number>>;

export const RECORDED = {
  date: "2026-12-07",
  typescript: "6.0.3",
  node: "v24.21.0",
  /** Shipping needs several delivery addresses (address becomes a list). */
  addresses: {
    shared: {
      "billing/invoice.ts": 4,
      "billing/tax.ts": 1,
      "shipping/label.ts": 4,
      "shipping/notify.ts": 1,
      "shipping/route.ts": 2,
    },
    contexts: {
      "shipping/fromCustomers.ts": 1,
      "shipping/label.ts": 4,
      "shipping/notify.ts": 1,
      "shipping/route.ts": 2,
    },
  } satisfies Record<Variant, ErrorsByFile>,
  /** The customer sign-up team renames the name field. */
  rename: {
    shared: { "billing/invoice.ts": 1, "shipping/label.ts": 1, "shipping/notify.ts": 1 },
    contexts: { "billing/fromCustomers.ts": 1, "shipping/fromCustomers.ts": 1 },
  } satisfies Record<Variant, ErrorsByFile>,
  /** The shared Customer model and the fields each team reads. */
  sharedFields: [
    "id",
    "name",
    "email",
    "phone",
    "address",
    "taxId",
    "paymentTerms",
    "creditLimit",
    "invoiceEmail",
    "deliveryNotes",
    "preferredCarrier",
  ],
  usedBy: {
    billing: ["address", "creditLimit", "email", "invoiceEmail", "name", "paymentTerms", "taxId"],
    shipping: ["address", "deliveryNotes", "name", "phone", "preferredCarrier"],
  },
  /** Field declarations per model in the contexts variant, and the two translators. */
  contextModels: { BillingAccount: 7, Recipient: 6, CustomerRegistered: 5 },
  translators: { files: 2, lines: 29 },
} as const;

/** Files of the lab that the scenes draw, by context. */
export const LAB_FILES = {
  billing: ["billing/invoice.ts", "billing/credit.ts", "billing/tax.ts"],
  shipping: ["shipping/label.ts", "shipping/route.ts", "shipping/notify.ts"],
  boundary: ["billing/fromCustomers.ts", "shipping/fromCustomers.ts"],
} as const;

export const totalErrors = (errors: ErrorsByFile): number =>
  Object.values(errors).reduce((sum, count) => sum + count, 0);

/** Errors in files of one part (billing, shipping, or the boundary translators). */
export function errorsIn(errors: ErrorsByFile, part: keyof typeof LAB_FILES): number {
  return Object.entries(errors)
    .filter(([file]) => (LAB_FILES[part] as readonly string[]).includes(file))
    .reduce((sum, [, count]) => sum + count, 0);
}
