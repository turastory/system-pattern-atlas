/*
 * The scenes replay the recorded runs (recordedRuns.ts) of a constructed example: the size and the
 * owners of one big pull request and of five small ones built from the same steps, routed with the
 * snippet's CODEOWNERS reader (snippets/code-review/review.ts). The merge-gate scene runs the
 * snippet's model of GitHub's documented pull_request rule over four states of one pull request;
 * it is a model, not a recording of GitHub. The review scene draws the comment counts Bacchelli and
 * Bird report from Microsoft.
 *
 * Thumbnail scenario (THUMBNAIL): one block for the big pull request (231 lines) with five owner
 * dots, then five small blocks of 10 to 90 lines with one dot each. The viewer should notice that
 * the same feature reaches each owner as one small piece.
 */
import codeowners from "@/snippets/code-review/CODEOWNERS?raw";
import {
  RECORDED,
  STEPS,
  linesOf,
  type Step,
} from "@/entities/pattern/catalog/code-review/recordedRuns";
import {
  mergeBlockers,
  parseCodeowners,
  reviewersFor,
  type PullRequest,
  type PullRequestRule,
} from "@/snippets/code-review/review";

export const THUMBNAIL = { periodMs: 7_000, stillAtMs: 5_500 } as const;

export type SceneId = "review" | "big" | "small" | "owners" | "gate" | "checks";

export const RULES = parseCodeowners(codeowners);

/** The pull_request rule in evidence/verify/code-review/ruleset.json. */
export const PR_RULE: PullRequestRule = {
  required_approving_review_count: 1,
  require_code_owner_review: true,
  dismiss_stale_reviews_on_push: true,
};

/** Comment categories Bacchelli and Bird counted in 570 review comments at Microsoft. */
export const COMMENTS = {
  total: 570,
  codeImprovement: 165,
  defect: 78,
  knowledgeTransfer: 12,
} as const;

export interface PullRequestSize {
  readonly name: Step | "big";
  readonly files: number;
  readonly lines: number;
  readonly owners: readonly string[];
}

export function sizeOf(name: Step | "big"): PullRequestSize {
  const run = name === "big" ? RECORDED.big : RECORDED.small[name];
  return {
    name,
    files: run.files.length,
    lines: linesOf(run.files),
    owners: reviewersFor(
      RULES,
      run.files.map((d) => d.file),
    ),
  };
}

export type GateState = "none" | "other" | "owner" | "pushed";

/** The billing pull request in four states, each with the approvals it has. */
export function gateOf(state: GateState): readonly string[] {
  const files = RECORDED.small["2-billing"].files.map((d) => d.file);
  const base: PullRequest = { files, pushes: 1, approvals: [] };
  const pr: PullRequest =
    state === "none"
      ? base
      : state === "other"
        ? { ...base, approvals: [{ by: "ana", as: ["@shop/web"], push: 0 }] }
        : state === "owner"
          ? { ...base, approvals: [{ by: "bo", as: ["@shop/payments"], push: 0 }] }
          : { ...base, pushes: 2, approvals: [{ by: "bo", as: ["@shop/payments"], push: 0 }] };
  return mergeBlockers(RULES, PR_RULE, pr);
}

export const GATE_STATES: readonly GateState[] = ["none", "other", "owner", "pushed"];

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const small = STEPS.map(sizeOf);
  switch (scene) {
    case "review":
      return ok(COMMENTS.codeImprovement > COMMENTS.defect);
    case "big":
      return ok(sizeOf("big").owners.length === 5 && sizeOf("big").lines > 200);
    case "small":
      return ok(
        small.every((pr) => pr.owners.length === 1 && pr.lines <= 100) &&
          small.reduce((sum, pr) => sum + pr.lines, 0) === sizeOf("big").lines &&
          STEPS.every((step) => RECORDED.small[step].test === "PASS") &&
          RECORDED.sameTree,
      );
    case "owners":
      return ok(
        [RECORDED.big, ...STEPS.map((s) => RECORDED.small[s])].every((run) =>
          run.files.every((d) => reviewersFor(RULES, [d.file]).join() === d.owner),
        ) && RECORDED.unownedFiles === 0,
      );
    case "gate":
      return ok(
        gateOf("none").length > 0 &&
          gateOf("other").length > 0 &&
          gateOf("owner").length === 0 &&
          gateOf("pushed").length > 0,
      );
    case "checks":
      return ok(
        RECORDED.big.test === "PASS" &&
          RECORDED.ruleset.errors === "none" &&
          RECORDED.ruleset.typo.includes("required_approving_review_count"),
      );
  }
}
