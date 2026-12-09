/**
 * A Conway's law check for a codebase, the same as conway.go.
 *
 * Conway (1968): if two subsystems communicate, the groups that designed them must have agreed an
 * interface, so the system's graph maps onto the organization's communication graph. Given who
 * owns each module (CODEOWNERS), the module dependencies and the channels between teams, `check`
 * lists the dependencies inside one team, between teams that talk, and between teams that don't.
 * The last group is where that mapping fails today.
 *
 * `propagationCost` is the coupling measure MacCormack, Rusnak and Baldwin used to compare
 * products built by different organizations: the share of (module, module) pairs, counting each
 * module with itself, where the first depends on the second directly or through a chain.
 */
export interface Rule {
  /** "*" or a directory such as "/catalog/". */
  readonly pattern: string;
  readonly team: string;
}

export interface Edge {
  readonly from: string;
  readonly to: string;
}

export type Channel = readonly [string, string];

export interface Report {
  readonly internal: number;
  readonly crossTeam: readonly Edge[];
  readonly unchanneled: readonly Edge[];
  readonly unowned: readonly string[];
}

/** Reads `pattern team` lines of a CODEOWNERS file (first owner only; comments skipped). */
export function parseRules(codeowners: string): Rule[] {
  return codeowners
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"))
    .map((line) => {
      const [pattern = "", team = ""] = line.split(/\s+/);
      return { pattern, team };
    });
}

/** Team of the last matching rule, as in GitHub's CODEOWNERS; "" when none matches. */
export function ownerOf(rules: readonly Rule[], modulePath: string): string {
  const path = `/${modulePath.split("/").filter(Boolean).join("/")}/`;
  let owner = "";
  for (const rule of rules)
    if (rule.pattern === "*" || path.startsWith(rule.pattern)) owner = rule.team;
  return owner;
}

export function check(
  rules: readonly Rule[],
  deps: readonly Edge[],
  channels: readonly Channel[],
): Report {
  const talk = new Set(channels.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
  let internal = 0;
  const crossTeam: Edge[] = [];
  const unchanneled: Edge[] = [];
  const unowned = new Set<string>();
  for (const dep of deps) {
    const a = ownerOf(rules, dep.from);
    const b = ownerOf(rules, dep.to);
    if (a === "") unowned.add(dep.from);
    if (b === "") unowned.add(dep.to);
    if (a === b) internal++;
    else if (talk.has(`${a}|${b}`)) crossTeam.push(dep);
    else unchanneled.push(dep);
  }
  return { internal, crossTeam, unchanneled, unowned: [...unowned] };
}

/** Density of the visibility matrix: reachable pairs (self included) over modules squared. */
export function propagationCost(modules: readonly string[], deps: readonly Edge[]): number {
  if (modules.length === 0) return 0;
  const known = new Set(modules);
  const next = new Map<string, string[]>();
  for (const { from, to } of deps) next.set(from, [...(next.get(from) ?? []), to]);
  let reachable = 0;
  for (const start of modules) {
    const seen = new Set([start]);
    const stack = [start];
    while (stack.length > 0) {
      const current = stack.pop() ?? "";
      for (const n of next.get(current) ?? [])
        if (known.has(n) && !seen.has(n)) {
          seen.add(n);
          stack.push(n);
        }
    }
    reachable += seen.size;
  }
  return reachable / (modules.length * modules.length);
}
