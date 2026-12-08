/**
 * Who has to review a pull request, and whether it may merge yet.
 *
 * `ownersOf` reads a CODEOWNERS file the way GitHub documents it
 * (https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners):
 * each line is a pattern and its owners, and the last matching pattern takes precedence. This
 * sketch covers the pattern forms GitHub's example uses (`*`, `*.js`, `/dir/`, `dir/`, `docs/*`,
 * `**\/logs`, a pattern with no owners) and not every gitignore rule.
 *
 * `mergeBlockers` checks the documented pull_request rule of a ruleset: a number of approving
 * reviews, approval from a code owner of every owned file, and approvals dismissed when a later
 * push changes the diff. It is a model of those rules, not GitHub's code.
 */
export interface OwnerRule {
  readonly pattern: string;
  readonly owners: readonly string[];
}

export function parseCodeowners(text: string): OwnerRule[] {
  const rules: OwnerRule[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.replace(/(^|\s)#.*$/, "").trim();
    if (line === "") continue;
    const [pattern = "", ...owners] = line.split(/\s+/);
    rules.push({ pattern, owners });
  }
  return rules;
}

const escape = (text: string) => text.replace(/[.+?^${}()|[\]\\]/g, "\\$&");

function toRegExp(pattern: string): RegExp {
  const anchored = pattern.startsWith("/") || pattern.slice(0, -1).includes("/");
  let body = pattern.replace(/^\//, "");
  const directory = body.endsWith("/");
  if (directory) body = body.slice(0, -1);
  const source = body
    .split("**/")
    .map((part) => escape(part).replaceAll("*", "[^/]*"))
    .join("(?:.*/)?");
  // `docs/*` matches files directly in docs/; other patterns also match everything beneath.
  const tail = body.endsWith("/*") ? "$" : directory ? "/" : "(?:/|$)";
  return new RegExp(`${anchored ? "^" : "(?:^|/)"}${source}${tail}`);
}

/** Owners of one path: the owners of the last matching rule, or none. */
export function ownersOf(rules: readonly OwnerRule[], path: string): readonly string[] {
  let owners: readonly string[] = [];
  for (const rule of rules) if (toRegExp(rule.pattern).test(path)) owners = rule.owners;
  return owners;
}

/** Every owner a pull request touching `files` requests a review from, sorted. */
export function reviewersFor(rules: readonly OwnerRule[], files: readonly string[]): string[] {
  return [...new Set(files.flatMap((file) => ownersOf(rules, file)))].toSorted();
}

export interface PullRequestRule {
  readonly required_approving_review_count: number;
  readonly require_code_owner_review: boolean;
  readonly dismiss_stale_reviews_on_push: boolean;
}

export interface Review {
  /** The reviewer and the owner names (user or team) that reviewer can approve for. */
  readonly by: string;
  readonly as: readonly string[];
  /** Index of the push the review was given on. */
  readonly push: number;
}

export interface PullRequest {
  readonly files: readonly string[];
  readonly pushes: number;
  readonly approvals: readonly Review[];
}

/** What still blocks the merge under `rule`; an empty list means it may merge. */
export function mergeBlockers(
  rules: readonly OwnerRule[],
  rule: PullRequestRule,
  pr: PullRequest,
): string[] {
  const latest = pr.pushes - 1;
  const counted = rule.dismiss_stale_reviews_on_push
    ? pr.approvals.filter((review) => review.push === latest)
    : pr.approvals;
  const blockers: string[] = [];
  if (counted.length < rule.required_approving_review_count)
    blockers.push(`approvals ${counted.length}/${rule.required_approving_review_count}`);
  if (rule.require_code_owner_review)
    for (const file of pr.files) {
      const owners = ownersOf(rules, file);
      if (owners.length === 0) continue;
      if (!counted.some((review) => review.as.some((name) => owners.includes(name))))
        blockers.push(`code owner of ${file}`);
    }
  return blockers;
}
