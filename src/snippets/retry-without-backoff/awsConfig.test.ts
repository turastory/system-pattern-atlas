import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

// Settings and values from the AWS SDKs and Tools Reference Guide (Retry behavior):
// https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html
// region is the general Region setting of the same config file:
// https://docs.aws.amazon.com/sdkref/latest/guide/feature-region.html
// research/verify/retry-without-backoff/run.sh also loads this file with aws-sdk-go-v2.
const RETRY_MODES = ["legacy", "standard", "adaptive"];
const KNOWN_KEYS = new Set(["region", "retry_mode", "max_attempts"]);

type Profiles = Record<string, Record<string, string>>;

function parse(ini: string): Profiles {
  const profiles: Profiles = {};
  let current: Record<string, string> | undefined;
  for (const raw of ini.split("\n")) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#") || line.startsWith(";")) continue;
    const section = /^\[(.+)\]$/.exec(line);
    if (section) {
      current = profiles[section[1]!] = {};
      continue;
    }
    const [key, ...rest] = line.split("=");
    if (!current || rest.length === 0) throw new Error(`stray line: ${line}`);
    current[key!.trim()] = rest.join("=").trim();
  }
  return profiles;
}

/** Problems with a profile's retry settings; empty when it is valid. */
function problems(profile: Record<string, string>): string[] {
  const found: string[] = [];
  for (const key of Object.keys(profile))
    if (!KNOWN_KEYS.has(key)) found.push(`unknown key ${key}`);
  const mode = profile.retry_mode;
  if (mode === undefined || !RETRY_MODES.includes(mode)) found.push(`retry_mode ${mode}`);
  const attempts = profile.max_attempts;
  // The SDK reads 0 as "use the default"; the guide says 1 turns retries off, so ask for >= 1.
  if (attempts === undefined || !/^\d+$/.test(attempts) || Number(attempts) < 1)
    found.push(`max_attempts ${attempts}`);
  return found;
}

const text = readFileSync(resolve(__dirname, "aws-config.ini"), "utf8");

describe("aws-config.ini", () => {
  it("sets standard retries with three attempts on the default profile", () => {
    const profile = parse(text).default!;
    expect(profile).toMatchObject({ retry_mode: "standard", max_attempts: "3" });
    expect(problems(profile)).toEqual([]);
  });

  it("flags broken copies", () => {
    const broken = (from: string, to: string) => problems(parse(text.replace(from, to)).default!);
    expect(broken("retry_mode = standard", "retry_mode = immediate")).toEqual([
      "retry_mode immediate",
    ]);
    expect(broken("max_attempts = 3", "max_attempts = 0")).toEqual(["max_attempts 0"]);
    expect(broken("max_attempts = 3", "max_attempts = three")).toEqual(["max_attempts three"]);
    expect(broken("retry_mode = standard", "retry_mod = standard")).toEqual([
      "unknown key retry_mod",
      "retry_mode undefined",
    ]);
  });
});
