/**
 * A constructed fleet of servers that receives the same stream of changes under four ways of
 * running it, and a drift check that compares a declared configuration with a live one. Same
 * model as fleet.go in this folder. A seed gives the same run every time.
 *
 * The declared state of a server is its base image plus its recipe: KEYS holds RECIPE_KEYS keys
 * that the recipe (Puppet, Chef, a Kubernetes manifest) sets, and the rest come from the base
 * image and no tool watches them. Each event is either a planned change to a recipe key, which is
 * recorded, or a hotfix someone types into one server, which is not.
 *
 * - "hand": every change is typed into each server; a planned change misses a server with
 *   probability missShare.
 * - "sync": a tool applies planned changes everywhere and re-applies the recipe every syncEvery
 *   events, so it reverts hotfixes to recipe keys but not to the other keys.
 * - "phoenix": "sync" plus each server is rebuilt from the base image and recipe every
 *   rebuildEvery events, the servers staggered two events apart.
 * - "immutable": no one changes a running server; every change, a hotfix too, goes into the
 *   definition and every server is replaced with a new one built from it.
 *
 * Snowflake Server and Phoenix Server: https://martinfowler.com/bliki/SnowflakeServer.html,
 * https://martinfowler.com/bliki/PhoenixServer.html. Configuration Synchronization and Immutable
 * Server (Kief Morris): https://martinfowler.com/bliki/ConfigurationSynchronization.html,
 * https://martinfowler.com/bliki/ImmutableServer.html
 */

/** mulberry32, a small seeded generator (the same as fleet.go). */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Constructed server settings: the recipe's keys first, then the base image's. */
export const KEYS = [
  "app.version",
  "nginx.version",
  "nginx.worker_processes",
  "tls.ciphers",
  "log.level",
  "ntp.server",
  "users.deploy",
  "openssl.version",
  "kernel.somaxconn",
  "libxml2.version",
  "etc.hosts",
  "swap",
] as const;
export const RECIPE_KEYS = 8;

export type Strategy = "hand" | "sync" | "phoenix" | "immutable";
export const STRATEGIES: readonly Strategy[] = ["hand", "sync", "phoenix", "immutable"];

export interface FleetConfig {
  readonly seed: number;
  readonly servers: number;
  readonly events: number;
  /** Share of events that are planned changes; the rest are hotfixes. */
  readonly plannedShare: number;
  /** "hand": chance that a planned change is not typed into a given server. */
  readonly missShare: number;
  /** "sync" and "phoenix": the recipe is re-applied after every syncEvery events. */
  readonly syncEvery: number;
  /** "phoenix": every server is rebuilt once per rebuildEvery events. */
  readonly rebuildEvery: number;
}

export const BASE: FleetConfig = {
  seed: 1,
  servers: 8,
  events: 48,
  plannedShare: 0.5,
  missShare: 0.1,
  syncEvery: 4,
  rebuildEvery: 16,
};

export type FleetEvent =
  | { readonly kind: "planned"; readonly key: number; readonly missed: readonly boolean[] }
  | { readonly kind: "hotfix"; readonly server: number; readonly key: number };

/** The change stream, drawn once per seed so every strategy gets the same events. */
export function events(c: FleetConfig): FleetEvent[] {
  const rng = createRng(c.seed);
  const out: FleetEvent[] = [];
  for (let t = 0; t < c.events; t++) {
    if (rng() < c.plannedShare) {
      const key = Math.floor(rng() * RECIPE_KEYS);
      const missed = Array.from({ length: c.servers }, () => rng() < c.missShare);
      out.push({ kind: "planned", key, missed });
    } else {
      const server = Math.floor(rng() * c.servers);
      const key = Math.floor(rng() * KEYS.length);
      out.push({ kind: "hotfix", server, key });
    }
  }
  return out;
}

/** Bit k set when key k of `live` differs from `declared`. */
export function driftMask(declared: readonly number[], live: readonly number[]): number {
  let mask = 0;
  for (let k = 0; k < declared.length; k++) if (declared[k] !== live[k]) mask |= 1 << k;
  return mask;
}

export const bits = (mask: number): number => {
  let n = 0;
  for (let m = mask; m; m &= m - 1) n++;
  return n;
};

export interface Frame {
  /** Per server, the keys that differ from the declared state (bit k for KEYS[k]). */
  readonly masks: readonly number[];
  /** Distinct whole configurations across the fleet. */
  readonly distinct: number;
  /** Servers whose configuration differs from the declared state. */
  readonly drifted: number;
  /** Keys that differ from the declared state, summed over the fleet. */
  readonly cells: number;
}

/** What replacing a server that fails after the last event takes, per server. */
export interface Rebuild {
  /** Steps to build the replacement. */
  readonly steps: number;
  /** Whether those steps run from a definition (true) or are typed in by hand (false). */
  readonly isAutomated: boolean;
  /** Per server, keys where its replacement would differ from it. */
  readonly differs: readonly number[];
  /** Per server, keys holding a hotfix nobody recorded. */
  readonly unrecorded: readonly number[];
}

export interface Report {
  readonly strategy: Strategy;
  /** frames[0] is the fleet before the first event, frames[t] after event t. */
  readonly frames: readonly Frame[];
  readonly planned: number;
  readonly hotfixes: number;
  /** "hand": planned changes that never reached a server, counted per server. */
  readonly missed: number;
  /** Values the recipe put back when it was re-applied. */
  readonly reverted: number;
  /** Servers built from the definition after the start (phoenix rebuilds, immutable replacements). */
  readonly rebuilt: number;
  readonly rebuild: Rebuild;
}

function frame(declared: readonly number[], fleet: readonly number[][]): Frame {
  const masks = fleet.map((cfg) => driftMask(declared, cfg));
  return {
    masks,
    distinct: new Set(fleet.map((cfg) => cfg.join(","))).size,
    drifted: masks.filter((m) => m !== 0).length,
    cells: masks.reduce((sum, m) => sum + bits(m), 0),
  };
}

/** Runs the change stream against a fleet under one strategy. */
export function run(c: FleetConfig, strategy: Strategy): Report {
  const declared = KEYS.map(() => 0);
  const fleet = Array.from({ length: c.servers }, () => [...declared]);
  const frames = [frame(declared, fleet)];
  let planned = 0;
  let hotfixes = 0;
  let missed = 0;
  let reverted = 0;
  let rebuilt = 0;
  const replaceAll = () => {
    for (let s = 0; s < c.servers; s++) fleet[s] = [...declared];
    rebuilt += c.servers;
  };
  events(c).forEach((e, t) => {
    // Values are unique per event: a planned change records t+1, a hotfix leaves -(t+1).
    if (e.kind === "planned") {
      planned++;
      declared[e.key] = t + 1;
      if (strategy === "immutable") replaceAll();
      else
        for (let s = 0; s < c.servers; s++) {
          if (strategy === "hand" && e.missed[s]) missed++;
          else fleet[s]![e.key] = t + 1;
        }
    } else {
      hotfixes++;
      if (strategy === "immutable") {
        declared[e.key] = -(t + 1);
        replaceAll();
      } else fleet[e.server]![e.key] = -(t + 1);
    }
    if ((strategy === "sync" || strategy === "phoenix") && (t + 1) % c.syncEvery === 0)
      for (const cfg of fleet)
        for (let k = 0; k < RECIPE_KEYS; k++)
          if (cfg[k] !== declared[k]) {
            cfg[k] = declared[k]!;
            reverted++;
          }
    if (strategy === "phoenix")
      for (let s = 0; s < c.servers; s++)
        if ((t + 1 + 2 * s) % c.rebuildEvery === 0) {
          fleet[s] = [...declared];
          rebuilt++;
        }
    frames.push(frame(declared, fleet));
  });
  return {
    strategy,
    frames,
    planned,
    hotfixes,
    missed,
    reverted,
    rebuilt,
    rebuild: {
      // By hand, the replacement replays every recorded change; otherwise one build.
      steps: strategy === "hand" ? planned : 1,
      isAutomated: strategy !== "hand",
      differs: fleet.map((cfg) => bits(driftMask(declared, cfg))),
      unrecorded: fleet.map((cfg) => cfg.filter((v, k) => v < 0 && v !== declared[k]).length),
    },
  };
}

/** A nested object as dotted paths to its leaf values ("spec.replicas" -> 6). */
export function flatten(value: unknown, prefix = ""): Record<string, unknown> {
  if (value === null || typeof value !== "object") return { [prefix]: value };
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    const path = prefix === "" ? key : `${prefix}.${key}`;
    Object.assign(out, flatten(child, path));
  }
  return out;
}

export interface Drift {
  /** Paths the declared file sets, with a different live value. */
  readonly changed: readonly { path: string; declared: unknown; live: unknown }[];
  /** Paths the declared file sets that the live object lacks. */
  readonly missing: readonly string[];
  /** Live paths outside the declared file: re-applying the file leaves them alone. */
  readonly outside: readonly string[];
}

/** Compares a declared configuration with the live one, path by path. */
export function drift(declared: unknown, live: unknown): Drift {
  const want = flatten(declared);
  const got = flatten(live);
  const changed: { path: string; declared: unknown; live: unknown }[] = [];
  const missing: string[] = [];
  for (const [path, value] of Object.entries(want)) {
    if (!(path in got)) missing.push(path);
    else if (got[path] !== value) changed.push({ path, declared: value, live: got[path] });
  }
  const outside = Object.keys(got).filter((path) => !(path in want));
  return { changed, missing, outside };
}
