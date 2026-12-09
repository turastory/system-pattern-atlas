import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import goMod from "@/snippets/hyrums-law/app.go.mod?raw";

/*
 * research/verify/hyrums-law/run.sh uses this file as the go.mod of a small main module and of a
 * copy without the godebug block, then asks the go command what it compiles in (go list
 * -f '{{.DefaultGODEBUG}}') and what recover() returns after panic(nil) in a test. It also checks
 * that a misspelt setting is rejected. https://go.dev/doc/godebug: godebug lines in go.mod work
 * from Go 1.23, only in the main module, and an unrecognized setting is an error.
 */
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/hyrums-law/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);

describe("hyrums-law go.mod", () => {
  it("asks for Go 1.26 semantics with the old panic(nil) behaviour", () => {
    expect(goMod).toMatch(/^go 1\.26\.0$/m);
    expect(goMod).toMatch(/^godebug \(\n\tpanicnil=1\n\)$/m);
  });

  it("was compiled with panicnil=1, and recover() returned nil only with it", () => {
    expect(results.get("godebug_default")).toBe(
      "default_godebug= recovered=*runtime.PanicNilError",
    );
    expect(results.get("godebug_panicnil")).toBe("default_godebug=panicnil=1 recovered=<nil>");
    expect(results.get("godebug_misspelt")).toMatch(/^exit=1 .*unknown godebug "panicnill"/);
  });

  it("is the file the recorded run used", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/hyrums-law/app.go.mod"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(results.get("go_mod_sha256"));
  });
});
