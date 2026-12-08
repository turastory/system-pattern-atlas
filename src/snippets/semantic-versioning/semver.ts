/**
 * Semantic Versioning 2.0.0 (https://semver.org/spec/v2.0.0.html) and the npm range forms a
 * package.json uses most (https://github.com/npm/node-semver): exact, ~ (tilde) and ^ (caret).
 * Build metadata is parsed and dropped. Ranges here match releases only;
 * npm also lets a range name a pre-release of the same version, which this sketch leaves out.
 */
export interface Version {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly prerelease: readonly string[];
}

const NUMERIC = /^(0|[1-9]\d*)$/;
const VERSION =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

export function parse(text: string): Version {
  const match = VERSION.exec(text);
  if (!match) throw new Error(`not a semantic version: ${text}`);
  const prerelease = match[4]?.split(".") ?? [];
  // Spec item 9: numeric pre-release identifiers must not include leading zeroes.
  for (const id of prerelease)
    if (/^\d+$/.test(id) && !NUMERIC.test(id)) throw new Error(`leading zero in ${text}`);
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), prerelease };
}

function compareIdentifiers(a: string, b: string): number {
  const an = NUMERIC.test(a);
  const bn = NUMERIC.test(b);
  if (an && bn) return Number(a) - Number(b);
  if (an) return -1; // numeric identifiers have lower precedence than alphanumeric ones
  if (bn) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Spec item 11: negative when a has lower precedence than b. */
export function compare(a: string, b: string): number {
  const x = parse(a);
  const y = parse(b);
  const core = x.major - y.major || x.minor - y.minor || x.patch - y.patch;
  if (core !== 0) return core;
  if (x.prerelease.length === 0 || y.prerelease.length === 0)
    return y.prerelease.length - x.prerelease.length; // a release outranks its pre-releases
  for (let i = 0; i < Math.min(x.prerelease.length, y.prerelease.length); i++) {
    const order = compareIdentifiers(x.prerelease[i] ?? "", y.prerelease[i] ?? "");
    if (order !== 0) return order;
  }
  return x.prerelease.length - y.prerelease.length;
}

/** The half-open interval [lower, upper) a range allows; upper is undefined for exact. */
export function bounds(range: string): { readonly lower: string; readonly upper?: string } {
  const op = range[0];
  if (op !== "^" && op !== "~") return { lower: range };
  const v = parse(range.slice(1));
  const lower = `${v.major}.${v.minor}.${v.patch}`;
  if (op === "~") return { lower, upper: `${v.major}.${v.minor + 1}.0` };
  // Caret: changes that keep the left-most non-zero part of [major, minor, patch].
  if (v.major > 0) return { lower, upper: `${v.major + 1}.0.0` };
  if (v.minor > 0) return { lower, upper: `0.${v.minor + 1}.0` };
  return { lower, upper: `0.0.${v.patch + 1}` };
}

export function satisfies(version: string, range: string): boolean {
  if (parse(version).prerelease.length > 0) return false;
  const { lower, upper } = bounds(range);
  if (upper === undefined) return compare(version, lower) === 0;
  return compare(version, lower) >= 0 && compare(version, upper) < 0;
}

/** What npm installs for a range with no lockfile: the highest published version it allows. */
export function maxSatisfying(published: readonly string[], range: string): string | undefined {
  return published
    .filter((v) => satisfies(v, range))
    .toSorted(compare)
    .at(-1);
}

export type Change = "breaking" | "feature" | "fix";

/**
 * The next version for a change to the public API (spec items 6 to 8). In 0.y.z anything may
 * change (item 4); a breaking change bumps the minor here, the boundary npm's caret keeps.
 */
export function next(version: string, change: Change): string {
  const v = parse(version);
  if (change === "breaking") return v.major === 0 ? `0.${v.minor + 1}.0` : `${v.major + 1}.0.0`;
  if (change === "feature") return `${v.major}.${v.minor + 1}.0`;
  return `${v.major}.${v.minor}.${v.patch + 1}`;
}
