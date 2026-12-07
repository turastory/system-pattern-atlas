// Values copied from the recorded runs in evidence/verify/composite/results.tsv
// (research/verify/composite/run.sh, 2026-12-08, one machine, no Docker). The lab prices one
// cart tree two ways: "switchy" keeps plain node types and a type switch in each of four
// operations; "comp" is a composite where every node implements one Item interface. A GiftCard
// kind is then added, and later a Names operation. recordedRuns.test.ts checks every value
// against that file.

export type Variant = "switchy" | "comp";

/** The four operations every lab state runs on the cart. */
export const OPERATIONS = ["Price", "Weight", "Count", "Render"] as const;
export type Operation = (typeof OPERATIONS)[number];

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  node: "v24.21.0",
  tsc: "6.0.3",
  golangciLint: "2.15.0",
  /** go/ast on the "before" state. */
  count: {
    switchy: { typeSwitches: 4, caseClauses: 8 },
    comp: { typeSwitches: 0, caseClauses: 0 },
  } satisfies Record<Variant, unknown>,
  /** Existing declarations changed, and declarations added, from one state to the next. */
  diff: {
    kindSwitchy: { changed: 0, added: 2 },
    kindComp: { changed: 0, added: 5, filesChanged: 0, filesAdded: 1 },
    kindfixSwitchy: { changed: 4, added: 2, filesChanged: 5 },
    opSwitchy: { changed: 0, added: 1 },
    opComp: { changed: 1, added: 3, filesChanged: 4 },
  },
  /** The cart's results in each state. */
  totals: {
    beforeComp: { price: 195000, weight: 11000, count: 3, lines: 5 },
    kindComp: { price: 245000, weight: 11000, count: 4, lines: 6 },
    kindSwitchy: { price: 195000, weight: 11000, count: 3, lines: 5, wrongOps: 3 },
    kindfixSwitchy: { price: 245000, weight: 11000, count: 4, lines: 6, wrongOps: 0 },
  },
  /** go build -gcflags=-e on the composite GiftCard without Render. */
  missing: { errors: 1, method: "Render" },
  /** golangci-lint gochecksumtype on the switch variant. */
  lint: { before: 0, kind: 4, kindfix: 0 },
  /** go test -bench, nanoseconds per node, median of 6 runs, -cpu 1. */
  bench: {
    Recursive: { 10: 1.21, 1000: 2.69, 100000: 2.83 },
    Iterative: { 10: 8.9, 1000: 6.68, 100000: 16.8 },
  },
  ts: {
    transparent: { errors: 0 },
    safe: { errors: 1, code: "TS2339" },
    runtimeTransparent: "a product cannot hold items",
    /** Node v24, default stack: deepest cart a recursive price() walked; first depth that threw. */
    maxRecursiveDepth: 10338,
    firstFailingDepth: 10339,
    iterativeDepth: 1000000,
  },
} as const;

/** Did the switch variant give a wrong result for this operation once the GiftCard was added? */
export function wrongAfterKind(operation: Operation): boolean {
  type Totals = Record<"price" | "weight" | "count" | "lines", number>;
  const got: Totals = RECORDED.totals.kindSwitchy;
  const want: Totals = RECORDED.totals.kindComp;
  switch (operation) {
    case "Price":
      return got.price !== want.price;
    case "Weight":
      return got.weight !== want.weight;
    case "Count":
      return got.count !== want.count;
    case "Render":
      return got.lines !== want.lines;
  }
}
