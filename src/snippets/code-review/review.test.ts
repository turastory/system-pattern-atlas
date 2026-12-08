import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import codeowners from "@/snippets/code-review/CODEOWNERS?raw";
import {
  mergeBlockers,
  ownersOf,
  parseCodeowners,
  reviewersFor,
  type PullRequestRule,
} from "@/snippets/code-review/review";

// Recorded runs (research/verify/code-review/run.sh), copied under evidence/.
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/code-review/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);

// The patterns of GitHub's example CODEOWNERS file, with what the docs say each one matches.
const GITHUB_EXAMPLE = parseCodeowners(`
*       @global-owner1 @global-owner2
*.js    @js-owner #This is an inline comment.
*.go docs@example.com
*.txt @octo-org/octocats
/build/logs/ @doctocat
docs/*  docs@example.com
apps/ @octocat
/docs/ @doctocat
/scripts/ @doctocat @octocat
**/logs @octocat
/apps/ @octocat
/apps/github
`);

describe("ownersOf", () => {
  it("follows GitHub's example: the last matching pattern wins", () => {
    const owners = (path: string) => ownersOf(GITHUB_EXAMPLE, path);
    expect(owners("README.md")).toEqual(["@global-owner1", "@global-owner2"]);
    expect(owners("web/app.js")).toEqual(["@js-owner"]);
    expect(owners("build/logs/today.txt")).toEqual(["@octocat"]); // **/logs comes later
    expect(owners("scripts/deploy.sh")).toEqual(["@doctocat", "@octocat"]);
    expect(owners("deeply/nested/logs/a.md")).toEqual(["@octocat"]);
    expect(owners("apps/github/main.go")).toEqual([]); // the rule with no owners
    expect(owners("apps/web/main.rb")).toEqual(["@octocat"]);
  });

  it("matches docs/* only directly inside docs/", () => {
    const rules = parseCodeowners("*  @all\ndocs/*  docs@example.com");
    expect(ownersOf(rules, "docs/getting-started.md")).toEqual(["docs@example.com"]);
    expect(ownersOf(rules, "docs/build-app/troubleshooting.md")).toEqual(["@all"]);
  });

  it("agrees with hmarr/codeowners on every file of the recorded pull requests", () => {
    const rules = parseCodeowners(codeowners);
    const keys = [...results.keys()].filter((key) => /^pr_.*_owned$/.test(key));
    expect(keys.length).toBe(6);
    for (const key of keys)
      for (const pair of (results.get(key) ?? "").split(",")) {
        const [file = "", owners = ""] = pair.split(":");
        expect(ownersOf(rules, file).join(" "), file).toBe(owners);
      }
  });

  it("requests five owners for the big pull request and one for each small one", () => {
    const rules = parseCodeowners(codeowners);
    const files = (key: string) =>
      /list=(\S+)/
        .exec(results.get(key) ?? "")?.[1]
        ?.split(",")
        .map((item) => item.split(":")[0] ?? "") ?? [];
    expect(reviewersFor(rules, files("pr_big"))).toHaveLength(5);
    for (const step of ["1-migration", "2-billing", "3-api", "4-web", "5-docs"])
      expect(reviewersFor(rules, files(`pr_${step}`)), step).toHaveLength(1);
  });
});

describe("mergeBlockers (a model of the documented pull_request rule)", () => {
  const rules = parseCodeowners(codeowners);
  const rule: PullRequestRule = {
    required_approving_review_count: 1,
    require_code_owner_review: true,
    dismiss_stale_reviews_on_push: true,
  };
  const files = ["billing/refund.go", "billing/refund_test.go"];

  it("blocks with no approval", () => {
    expect(mergeBlockers(rules, rule, { files, pushes: 1, approvals: [] })).toEqual([
      "approvals 0/1",
      "code owner of billing/refund.go",
      "code owner of billing/refund_test.go",
    ]);
  });

  it("blocks an approval from someone who does not own the files", () => {
    const approvals = [{ by: "ana", as: ["@shop/web"], push: 0 }];
    expect(mergeBlockers(rules, rule, { files, pushes: 1, approvals })).toHaveLength(2);
  });

  it("lets an owner's approval through until a later push dismisses it", () => {
    const approvals = [{ by: "bo", as: ["@shop/payments"], push: 0 }];
    expect(mergeBlockers(rules, rule, { files, pushes: 1, approvals })).toEqual([]);
    expect(mergeBlockers(rules, rule, { files, pushes: 2, approvals })).toHaveLength(3);
    const kept = { ...rule, dismiss_stale_reviews_on_push: false };
    expect(mergeBlockers(rules, kept, { files, pushes: 2, approvals })).toEqual([]);
  });
});
