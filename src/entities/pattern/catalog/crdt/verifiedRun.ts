// Rows copied from the recorded runs in evidence/verify/crdt (research/verify/crdt/run.sh,
// 2026-12-04): results.tsv is the Automerge run, riak-results.tsv the Riak KV set run.
// verifiedRun.test.ts checks every value here against those files.

export interface AutomergeStep {
  readonly step: string;
  readonly replica: "base" | "A" | "B" | "AB" | "BA" | "AB=BA" | "AB+B";
  readonly cart: string;
  readonly likes: string;
  readonly plainLikes: string;
  readonly title: string;
}

export const AUTOMERGE_RUN = {
  date: "2026-12-04",
  library: "@automerge/automerge",
  version: "3.5.0",
  steps: [
    { step: "0", replica: "base", cart: "milk", likes: "0", plainLikes: "0", title: "cart" },
    { step: "1", replica: "A", cart: "(empty)", likes: "2", plainLikes: "2", title: "Alice" },
    { step: "2", replica: "B", cart: "milk,eggs", likes: "3", plainLikes: "3", title: "Bob" },
    { step: "3", replica: "AB", cart: "eggs", likes: "5", plainLikes: "3", title: "Bob" },
    { step: "4", replica: "BA", cart: "eggs", likes: "5", plainLikes: "3", title: "Bob" },
    { step: "5", replica: "AB=BA", cart: "eggs", likes: "5", plainLikes: "3", title: "Bob" },
    { step: "6", replica: "AB+B", cart: "eggs", likes: "5", plainLikes: "3", title: "Bob" },
  ] satisfies readonly AutomergeStep[],
  /** The conflicts both merges reported, with operation ids (counter@actor). */
  conflicts:
    "plainLikes conflicts: 2 (op 18@aa), 3 (op 24@bb); title conflicts: Alice (op 19@aa), Bob (op 25@bb)",
  /** Step 5's note: both merge orders give the same value and heads. */
  sameOrder: "same_value=true same_heads=true changes=10 save_bytes=455",
  /** Step 6's note: merging B into AB again changes nothing. */
  repeat: "same_heads_as_AB=true",
} as const;

export function automergeStep(replica: AutomergeStep["replica"]): AutomergeStep {
  const found = AUTOMERGE_RUN.steps.find((item) => item.replica === replica);
  if (!found) throw new Error(`no recorded step ${replica}`);
  return found;
}

export interface RiakStep {
  readonly step: string;
  readonly case: "type" | "other-item" | "same-item";
  readonly actor: "operator" | "setup" | "Alice" | "Bob" | "Carol";
  readonly status: string;
  readonly value: string;
}

export const RIAK_RUN = {
  date: "2026-12-04",
  image: "basho/riak-kv:latest",
  version: "2.2.3",
  steps: [
    {
      step: "0",
      case: "type",
      actor: "operator",
      status: "ok",
      value: "datatype: set, allow_mult: true, last_write_wins: false, n_val: 3",
    },
    { step: "2", case: "other-item", actor: "Alice", status: "200", value: "milk" },
    { step: "5", case: "other-item", actor: "Carol", status: "200", value: "eggs" },
    { step: "7", case: "same-item", actor: "Alice", status: "200", value: "milk" },
    { step: "10", case: "same-item", actor: "Carol", status: "200", value: "milk" },
  ] satisfies readonly RiakStep[],
} as const;
