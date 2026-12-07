// Values copied from the recorded runs in evidence/verify/state/results.tsv
// (research/verify/state/run.sh, 2026-12-08, one machine, no Docker). The lab in
// research/verify/state/lab has one order module in six states: "flags" keeps one boolean per
// step and checks them in if-chains, "table" keeps one State value and a transition table; each
// before a "packed" step is added, with only the new constants added ("constonly"), and after the
// step is handled ("after"). recordedRuns.test.ts checks every value against that file.

export type Variant = "flags" | "table";

export interface PropertyRun {
  /** Event sequences of length 1 to 6, all of them. */
  readonly sequences: number;
  /** Sequences whose accepted events broke a rule. */
  readonly violations: number;
  /** The shortest breaking sequence and the rule, as the test printed it. */
  readonly first: string;
}

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  golangciLint: "2.15.0",
  tsc: "6.0.3",
  property: {
    flagsBefore: { sequences: 5460, violations: 528, first: "pay,cancel,ship:ship_after_cancel" },
    flagsAfter: { sequences: 19530, violations: 1244, first: "pay,cancel,pack:pack_after_cancel" },
    tableBefore: { sequences: 5460, violations: 0, first: "" },
    tableAfter: { sequences: 19530, violations: 0, first: "" },
  } satisfies Record<string, PropertyRun>,
  /** Top-level declarations the packed step added or changed (go/parser). */
  decls: {
    flags: {
      changed: [
        "Event.String",
        "Events",
        "Order",
        "Order.Fire",
        "Order.Status",
        "Order.cancel",
        "Order.ship",
        "Pay",
      ],
      added: ["Order.pack"],
    },
    table: {
      changed: [
        "Created",
        "Event.String",
        "Events",
        "Pay",
        "State.IsTerminal",
        "State.String",
        "transitions",
      ],
      added: [],
    },
  } satisfies Record<Variant, { changed: readonly string[]; added: readonly string[] }>,
  /** Declarations the exhaustive linter flagged once only the new constants were added. */
  lint: {
    flags: ["Event.String", "Order.Fire"],
    table: ["Event.String", "State.IsTerminal", "State.String", "transitions"],
  } satisfies Record<Variant, readonly string[]>,
  /** tsc --strict on the union with a never check, after a member was added. */
  tscConstonly: { errors: 1, code: "TS2322" },
} as const;

/**
 * Declarations that are the change itself rather than a place it has to reach: the State and
 * Event constant blocks (named by their first constant) and the Events list.
 */
export const TRIGGERS: readonly string[] = ["Pay", "Created", "Events"];

/** Declarations a new step had to reach, with whether the linter pointed at each. */
export function placesOf(variant: Variant): { name: string; flagged: boolean; isNew: boolean }[] {
  const { changed, added } = RECORDED.decls[variant];
  const flagged: readonly string[] = RECORDED.lint[variant];
  return [...changed, ...added]
    .filter((name) => !TRIGGERS.includes(name))
    .map((name) => ({
      name,
      flagged: flagged.includes(name),
      isNew: (added as readonly string[]).includes(name),
    }));
}
