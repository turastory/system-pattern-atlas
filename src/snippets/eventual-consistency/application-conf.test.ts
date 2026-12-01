import { describe, expect, it } from "vitest";

import source from "@/snippets/eventual-consistency/application.conf?raw";
import {
  CONSISTENCY_LEVELS,
  unknownKeys,
} from "@/snippets/eventual-consistency/cassandraDriverKeys";
import { blockFor, overlaps } from "@/snippets/eventual-consistency/eventualConsistency";

/**
 * Flattens the HOCON subset this file uses: `path {` opens a block, `}` closes it, `key = value`
 * sets a value, `#` starts a comment. research/verify/eventual-consistency/run.sh parses the same
 * file with the driver's own loader.
 */
function flatten(text: string): Record<string, string> {
  const scope: string[] = [];
  const entries: Record<string, string> = {};
  for (const raw of text.split("\n")) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    if (line === "}") {
      scope.pop();
    } else if (line.endsWith("{")) {
      scope.push(line.slice(0, -1).trim());
    } else {
      const at = line.indexOf("=");
      entries[[...scope, line.slice(0, at).trim()].join(".")] = line.slice(at + 1).trim();
    }
  }
  return entries;
}

const all = flatten(source);
const driver = Object.fromEntries(
  Object.entries(all).map(([key, value]) => [key.replace(/^datastax-java-driver\./, ""), value]),
);

describe("application.conf", () => {
  it("puts every setting under datastax-java-driver", () => {
    expect(Object.keys(all).every((key) => key.startsWith("datastax-java-driver."))).toBe(true);
  });

  it("uses only option paths the driver defines", () => {
    expect(unknownKeys(Object.keys(driver))).toEqual([]);
  });

  it("catches a misspelled key, which the driver would ignore and run at LOCAL_ONE", () => {
    expect(
      unknownKeys(["basic.request.consistancy", "profiles.feed-read.basic.consistency"]),
    ).toEqual(["basic.request.consistancy", "profiles.feed-read.basic.consistency"]);
  });

  it("uses consistency level names the driver knows", () => {
    const levels = Object.entries(driver)
      .filter(([key]) => key.endsWith("consistency"))
      .map(([, value]) => value);
    expect(levels).toEqual(["QUORUM", "SERIAL", "ONE"]);
    expect(levels.every((level) => CONSISTENCY_LEVELS.has(level))).toBe(true);
    expect(CONSISTENCY_LEVELS.has("QUORM")).toBe(false);
  });

  it("reads and writes at QUORUM by default, so reads overlap acknowledged writes (RF 3)", () => {
    expect(driver["basic.request.consistency"]).toBe("QUORUM");
    expect(blockFor("QUORUM", 3)).toBe(2);
    expect(overlaps("QUORUM", "QUORUM", 3)).toBe(true);
  });

  it("keeps the fast, possibly stale read in its own profile", () => {
    expect(driver["profiles.feed-read.basic.request.consistency"]).toBe("ONE");
    expect(overlaps("ONE", "QUORUM", 3)).toBe(false);
  });
});
