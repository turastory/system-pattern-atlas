/**
 * Which generic mitigation to try first while the cause of an incident is still unknown, and
 * the capacity check that says whether draining the bad instances is safe. The recorded
 * mitigate-first runs called chooseMitigation for every case and rendered every nginx change
 * with drain() and setServers().
 *
 * The order is narrowest first: turn off the flag of the recent change, roll the recent change
 * back, drain the instances that fail. Draining is skipped when the instances left could not
 * carry the load; then add instances first. Investigating the cause always comes last, after
 * the damage has stopped.
 */
export interface Situation {
  /** A change shipped shortly before the impact started. */
  readonly recentChange?: {
    /** The flag that turns the changed code path off, if it has one. */
    readonly flag?: string;
    /** The previous version can still run on the current data and schema. */
    readonly rollbackSafe: boolean;
  };
  readonly instances: number;
  /** Instances that fail while the rest are healthy. 0 when every instance fails alike. */
  readonly badInstances: number;
  /** Requests per second one instance serves at full use. */
  readonly perInstanceRps: number;
  readonly loadRps: number;
  /** Highest share of capacity the remaining instances may run at. Default 0.8. */
  readonly maxUtilization?: number;
}

export type Action =
  | { readonly kind: "flag-off"; readonly flag: string }
  | { readonly kind: "rollback" }
  | { readonly kind: "drain"; readonly count: number }
  | { readonly kind: "upsize-then-drain"; readonly add: number; readonly count: number }
  | { readonly kind: "investigate" };

export interface DrainCheck {
  /** Requests per second the healthy instances serve at full use. */
  readonly remainingRps: number;
  /** Load over that capacity once the bad instances are out. */
  readonly utilization: number;
  readonly safe: boolean;
  /** Instances to add before draining so utilization stays at or under the limit. */
  readonly add: number;
}

export function drainCheck(s: Situation): DrainCheck {
  const limit = s.maxUtilization ?? 0.8;
  const healthy = s.instances - s.badInstances;
  const remainingRps = healthy * s.perInstanceRps;
  const utilization = remainingRps > 0 ? s.loadRps / remainingRps : Infinity;
  const needed = Math.ceil(s.loadRps / (s.perInstanceRps * limit));
  return {
    remainingRps,
    utilization,
    safe: utilization <= limit,
    add: Math.max(0, needed - healthy),
  };
}

export function chooseMitigation(s: Situation): {
  readonly actions: readonly Action[];
  readonly skipped: readonly { readonly kind: Action["kind"]; readonly reason: string }[];
} {
  const actions: Action[] = [];
  const skipped: { kind: Action["kind"]; reason: string }[] = [];
  const change = s.recentChange;
  if (change?.flag) actions.push({ kind: "flag-off", flag: change.flag });
  if (change && change.rollbackSafe) actions.push({ kind: "rollback" });
  else if (change)
    skipped.push({ kind: "rollback", reason: "the previous version cannot read the current data" });
  if (s.badInstances > 0 && s.badInstances < s.instances) {
    const check = drainCheck(s);
    if (check.safe) actions.push({ kind: "drain", count: s.badInstances });
    else {
      skipped.push({
        kind: "drain",
        reason: `the rest would run at ${Math.round(check.utilization * 100)}% of capacity`,
      });
      actions.push({ kind: "upsize-then-drain", add: check.add, count: s.badInstances });
    }
  }
  actions.push({ kind: "investigate" });
  return { actions, skipped };
}

/** Marks `server` down in the upstream block, so nginx sends it no new requests after reload. */
export function drain(conf: string, server: string): string {
  const line = new RegExp(`^(\\s*server ${server.replace(/[.:]/g, "\\$&")})(?: down)?;$`, "m");
  if (!line.test(conf)) throw new Error(`no server ${server} in the upstream block`);
  return conf.replace(line, "$1 down;");
}

/** Replaces the servers of the first upstream block, e.g. to roll back to another version. */
export function setServers(conf: string, servers: readonly string[]): string {
  const block = /(upstream \w+ \{\n)((?:\s*server [^\n]*;\n)+)/;
  if (!block.test(conf)) throw new Error("no upstream block");
  return conf.replace(block, (_, head: string) =>
    [head, ...servers.map((server) => `    server ${server};\n`)].join(""),
  );
}
