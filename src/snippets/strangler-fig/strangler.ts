/**
 * The routing table of a strangler fig facade: which system, legacy or the new one, answers each
 * endpoint at each step of a migration. The page's nginx.conf writes the same table as a map,
 * and its scenes run this code.
 */

export type System = "legacy" | "modern";

export interface Rule {
  readonly method: string;
  /** Path prefix; with `exact`, the whole path. */
  readonly path: string;
  readonly exact?: boolean;
  /** Migration step that moves this endpoint to the new system. */
  readonly step: number;
}

/** One endpoint per step, in the order of the page's nginx.conf. */
export const MIGRATION: readonly Rule[] = [
  { method: "GET", path: "/catalog/", step: 1 },
  { method: "GET", path: "/orders/", step: 2 },
  { method: "POST", path: "/orders", exact: true, step: 3 },
  { method: "GET", path: "/customers/", step: 4 },
];

/** The rules in force at `step`; step 0 sends everything to the legacy system. */
export const rulesAt = (step: number): readonly Rule[] =>
  MIGRATION.filter((rule) => rule.step <= step);

const matches = (rule: Rule, method: string, path: string): boolean =>
  rule.method === method && (rule.exact ? path === rule.path : path.startsWith(rule.path));

/** Anything no rule names stays on the legacy system. */
export function systemFor(rules: readonly Rule[], method: string, path: string): System {
  return rules.some((rule) => matches(rule, method, path)) ? "modern" : "legacy";
}

export interface Request {
  readonly method: string;
  readonly path: string;
}

/**
 * The i-th request of a fixed traffic mix: in every 10, 4 catalog reads, 3 order reads, 2 new
 * orders and 1 customer read. The recorded runs send the same sequence.
 */
export function requestAt(i: number): Request {
  const k = i % 10;
  if (k < 4) return { method: "GET", path: `/catalog/${(i % 50) + 1}` };
  if (k < 7) return { method: "GET", path: `/orders/${(i % 200) + 1}` };
  if (k < 9) return { method: "POST", path: "/orders" };
  return { method: "GET", path: `/customers/${(i % 20) + 1}` };
}

/** Share of `requests` (0 to 1) the new system answers under `rules`. */
export function shareOnNew(rules: readonly Rule[], requests: readonly Request[]): number {
  const moved = requests.filter(
    (request) => systemFor(rules, request.method, request.path) === "modern",
  );
  return requests.length === 0 ? 0 : moved.length / requests.length;
}

/**
 * Shadow comparison for reads: both systems answer, the caller gets the legacy answer, and
 * every difference is counted. Only for requests that change no data.
 */
export function compareReads<T>(
  requests: readonly Request[],
  legacy: (request: Request) => T,
  modern: (request: Request) => T,
  same: (a: T, b: T) => boolean = (a, b) => a === b,
): { readonly answers: readonly T[]; readonly differ: readonly Request[] } {
  const differ: Request[] = [];
  const answers = requests.map((request) => {
    if (request.method !== "GET") throw new Error(`not a read: ${request.method} ${request.path}`);
    const old = legacy(request);
    if (!same(old, modern(request))) differ.push(request);
    return old;
  });
  return { answers, differ };
}
