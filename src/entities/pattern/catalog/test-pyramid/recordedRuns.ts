// Values copied from the recorded runs in evidence/verify/test-pyramid/results.tsv
// (research/verify/test-pyramid/run.py, 2026-12-08, one machine, no Docker). A constructed
// example: the lab in research/verify/test-pyramid/lab is one Go checkout service (pricing, an
// in-memory store, a checkout service, an HTTP API) tested three ways, each suite chosen by a
// build tag. "cone" checks almost every rule through HTTP; "unit" checks each pricing helper and
// has one HTTP smoke test; "pyramid" checks the rules through pricing.Price, has two service
// tests and two end-to-end tests. recordedRuns.test.ts checks every value against that file.

export type Suite = "cone" | "unit" | "pyramid";
export type Level = "Unit" | "Service" | "E2E";
export type Bug = "cap" | "boundary" | "wiring" | "save";
export type Pkg = "pricing" | "store" | "checkout" | "httpapi";

export const SUITES = ["cone", "unit", "pyramid"] as const satisfies readonly Suite[];
export const LEVELS = ["E2E", "Service", "Unit"] as const satisfies readonly Level[];
export const BUGS = ["cap", "boundary", "wiring", "save"] as const satisfies readonly Bug[];

/** Test functions of each suite as `package:name`, in the order results.tsv lists them. */
const TESTS: Record<Suite, readonly string[]> = {
  cone: [
    "checkout:TestService_Place_RejectsUnknownCoupon",
    "checkout:TestService_Place_StoresOrder",
    "httpapi:TestE2E_BadJSON400",
    "httpapi:TestE2E_CapOnLargeCart",
    "httpapi:TestE2E_FetchPlacedOrder",
    "httpapi:TestE2E_FreeShippingAfterDiscount",
    "httpapi:TestE2E_FreeShippingAtThreshold",
    "httpapi:TestE2E_RejectsEmptyCart",
    "httpapi:TestE2E_RejectsQty100",
    "httpapi:TestE2E_RejectsUnknownCoupon",
    "httpapi:TestE2E_RejectsZeroQty",
    "httpapi:TestE2E_Save10",
    "httpapi:TestE2E_Save20Capped",
    "httpapi:TestE2E_ShippingBelowThreshold",
    "httpapi:TestE2E_Subtotal",
    "httpapi:TestE2E_UnknownOrder404",
    "pricing:TestUnit_Price_SumsItems",
  ],
  unit: [
    "httpapi:TestE2E_Smoke",
    "pricing:TestUnit_Price_Combines",
    "pricing:TestUnit_Price_EmptyCart",
    "pricing:TestUnit_capDiscount_Over",
    "pricing:TestUnit_capDiscount_Under",
    "pricing:TestUnit_couponRate_Save10",
    "pricing:TestUnit_couponRate_Save20",
    "pricing:TestUnit_couponRate_Unknown",
    "pricing:TestUnit_shippingFee_AtThreshold",
    "pricing:TestUnit_shippingFee_Below",
    "pricing:TestUnit_subtotal_RejectsQty0",
    "pricing:TestUnit_subtotal_RejectsQty100",
    "pricing:TestUnit_subtotal_Sums",
    "store:TestUnit_Memory_GetUnknown",
    "store:TestUnit_Memory_SaveAssignsID",
  ],
  pyramid: [
    "checkout:TestService_Place_RejectsUnknownCouponAndStoresNothing",
    "checkout:TestService_Place_StoresPricedOrder",
    "httpapi:TestE2E_ErrorIs400",
    "httpapi:TestE2E_PlaceAndFetchWithCoupon",
    "pricing:TestUnit_Price_CapOnLargeCart",
    "pricing:TestUnit_Price_FreeShippingAtThreshold",
    "pricing:TestUnit_Price_RejectsEmptyCart",
    "pricing:TestUnit_Price_RejectsQty0",
    "pricing:TestUnit_Price_RejectsQty100",
    "pricing:TestUnit_Price_RejectsUnknownCoupon",
    "pricing:TestUnit_Price_Save10",
    "pricing:TestUnit_Price_Save20Capped",
    "pricing:TestUnit_Price_ShippingBelowThreshold",
    "pricing:TestUnit_Price_SumsItems",
    "store:TestUnit_Memory_GetUnknown",
    "store:TestUnit_Memory_SaveAssignsID",
  ],
};

export interface TestFn {
  readonly pkg: Pkg;
  readonly name: string;
  readonly level: Level;
}

const parse = (entry: string): TestFn => {
  const [pkg, name] = entry.split(":") as [Pkg, string];
  return { pkg, name, level: name.slice(4).split("_")[0] as Level };
};

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  actionlint: "1.7.7",
  tests: {
    cone: TESTS.cone.map(parse),
    unit: TESTS.unit.map(parse),
    pyramid: TESTS.pyramid.map(parse),
  } satisfies Record<Suite, readonly TestFn[]>,
  /**
   * One run of the whole suite from go test -json: package Elapsed of 50 runs minus that of an
   * empty run, divided by 50, summed over packages; seven rounds. The median is quoted. Startup
   * time varies between runs and the host ran other work, so single rounds are noisy (a round can
   * even come out negative).
   */
  timeUs: {
    cone: { median: 13020, min: 6720, max: 27520 },
    unit: { median: 960, min: 220, max: 4540 },
    pyramid: { median: 2280, min: -16240, max: 20800 },
  } satisfies Record<Suite, { median: number; min: number; max: number }>,
  /** Where each injected bug lives (lab/mutants.tsv). */
  bugPkg: {
    cap: "pricing",
    boundary: "pricing",
    wiring: "httpapi",
    save: "checkout",
  } satisfies Record<Bug, Pkg>,
  /** Tests that failed for each bug in each suite (go test -json). */
  failed: {
    cap: {
      cone: ["TestE2E_CapOnLargeCart", "TestE2E_FreeShippingAfterDiscount", "TestE2E_Save20Capped"],
      unit: ["TestUnit_Price_Combines", "TestUnit_capDiscount_Over"],
      pyramid: ["TestUnit_Price_CapOnLargeCart", "TestUnit_Price_Save20Capped"],
    },
    boundary: {
      cone: ["TestE2E_FreeShippingAfterDiscount", "TestE2E_FreeShippingAtThreshold"],
      unit: ["TestUnit_Price_Combines", "TestUnit_shippingFee_AtThreshold"],
      pyramid: ["TestUnit_Price_FreeShippingAtThreshold"],
    },
    wiring: {
      cone: [
        "TestE2E_CapOnLargeCart",
        "TestE2E_FreeShippingAfterDiscount",
        "TestE2E_RejectsUnknownCoupon",
        "TestE2E_Save10",
        "TestE2E_Save20Capped",
      ],
      unit: [],
      pyramid: ["TestE2E_ErrorIs400", "TestE2E_PlaceAndFetchWithCoupon"],
    },
    save: {
      cone: ["TestE2E_FetchPlacedOrder"],
      unit: [],
      pyramid: ["TestService_Place_StoresPricedOrder", "TestE2E_PlaceAndFetchWithCoupon"],
    },
  } satisfies Record<Bug, Record<Suite, readonly string[]>>,
  /** The refactor of pricing.go that keeps Price's behaviour (lab/refactor/pricing.go). */
  refactor: {
    added: 14,
    removed: 42,
    undefinedNames: ["capDiscount", "couponRate", "shippingFee", "subtotal"],
    notBuilt: { cone: [], unit: ["pricing"], pyramid: [] } satisfies Record<Suite, readonly Pkg[]>,
    /** Tests in packages that failed to build, and those that name a removed helper. */
    notRun: { cone: 0, unit: 12, pyramid: 0 } satisfies Record<Suite, number>,
    referencing: { cone: 0, unit: 10, pyramid: 0 } satisfies Record<Suite, number>,
    failed: { cone: 0, unit: 0, pyramid: 0 } satisfies Record<Suite, number>,
  },
  /** The two jobs of pyramid.yml run on the Go example. */
  workflow: {
    unit: { passed: 10, topLevel: 2, skipped: ["TestE2EPlaceOrder"] },
    e2e: { passed: 1, topLevel: 1, skipped: [] as readonly string[] },
  },
} as const;

export function countByLevel(suite: Suite): Record<Level, number> {
  const out: Record<Level, number> = { Unit: 0, Service: 0, E2E: 0 };
  for (const test of RECORDED.tests[suite]) out[test.level] += 1;
  return out;
}

export interface BugResult {
  readonly failed: number;
  readonly inBugPkg: number;
  readonly caught: boolean;
}

/** How many tests failed for a bug and how many of them live in the package holding the bug. */
export function bugResult(bug: Bug, suite: Suite): BugResult {
  const names = new Set<string>(RECORDED.failed[bug][suite]);
  const failing = RECORDED.tests[suite].filter((test) => names.has(test.name));
  return {
    failed: failing.length,
    inBugPkg: failing.filter((test) => test.pkg === RECORDED.bugPkg[bug]).length,
    caught: failing.length > 0,
  };
}
