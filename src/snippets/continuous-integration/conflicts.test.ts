import { describe, expect, it } from "vitest";

import { countConflicts, totalConflicts } from "@/snippets/continuous-integration/conflicts";

const merged = [
  '\tmux.HandleFunc("/healthz", ok)',
  "<<<<<<< HEAD",
  '\tmux.HandleFunc("/orders", notImplemented)',
  "=======",
  '\tmux.HandleFunc("/users", notImplemented)',
  '\tmux.HandleFunc("/admin", notImplemented)',
  ">>>>>>> dan",
  "\t// more routes above this line",
].join("\n");

describe("continuous-integration conflicts", () => {
  it("counts hunks and the lines on each side", () => {
    expect(countConflicts(merged)).toEqual({ hunks: 1, ours: 1, theirs: 2, base: 0 });
  });

  it("keeps the common ancestor's lines apart in diff3 style", () => {
    const diff3 = ["<<<<<<< HEAD", "a", "||||||| base", "o", "=======", "b", ">>>>>>> x"].join(
      "\n",
    );
    expect(countConflicts(diff3)).toEqual({ hunks: 1, ours: 1, theirs: 1, base: 1 });
  });

  it("finds nothing in a clean file", () => {
    expect(countConflicts("package server\n")).toEqual({ hunks: 0, ours: 0, theirs: 0, base: 0 });
  });

  it("adds up a series of merges", () => {
    const one = countConflicts(merged);
    expect(
      totalConflicts([
        { files: { "server/routes.go": one } },
        { files: {} },
        { files: { "server/routes.go": one, "config/config.go": one } },
      ]),
    ).toEqual({ conflictedMerges: 2, files: 3, hunks: 3, lines: 9 });
  });
});
