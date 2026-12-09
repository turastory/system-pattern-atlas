import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import config from "@/snippets/end-to-end-principle/go.env?raw";

/*
 * research/verify/end-to-end-principle/run.sh points GOENV at this file and checks with the real go
 * command (go1.26.0) that every key is a go environment variable (go env -json) and that go
 * reports these values; then it runs go mod download against a file:// proxy whose zip changed
 * after the first download. Module authentication: https://go.dev/ref/mod#authenticating
 * (read 2026-12-09).
 */
const settings = Object.fromEntries(
  config
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
);
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/end-to-end-principle/results.tsv"),
  "utf8",
);

describe("end-to-end-principle go.env", () => {
  it("keeps the checksum database on and builds read-only", () => {
    expect(settings).toEqual({
      GOPROXY: "https://proxy.golang.org,direct",
      GOSUMDB: "sum.golang.org",
      GOPRIVATE: "git.example.com/internal",
      GOFLAGS: "-mod=readonly",
    });
  });

  it("was read by go, and go.sum refused a changed zip from the proxy", () => {
    expect(results).toMatch(/^goenv_read\tkeys=4 all_known=true values_match=true$/m);
    expect(results).toMatch(
      /^gosum_tampered\texit_nonzero=true security_error=true checksum_mismatch=true$/m,
    );
    expect(results).toMatch(/^gosum_off\taccepted_changed_zip=true$/m);
  });
});
