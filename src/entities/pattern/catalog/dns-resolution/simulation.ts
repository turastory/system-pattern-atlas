import { negativeTtl, searchCandidates } from "@/snippets/dns-resolution/dnsCache";

/*
 * Thumbnail scenario (the "walk" case below, then the same name again):
 * - Start: a client asks the caching resolver for api.app.test with an empty cache.
 * - Event: the resolver asks the root, the TLD server and the authoritative server in turn.
 * - Notice: the second lookup is answered from the cache without asking anyone.
 */

/**
 * Every scene replays a recorded local run (research/verify/dns-resolution, copied to
 * evidence/verify/dns-resolution/results.tsv): BIND 9.20 as the lab's root, test. and app.test.
 * servers, each delaying its packets by 20 ms with tc netem, Unbound 1.26 as the caching
 * resolver, dig, a Go client and a JVM client, each in its own container on one Docker VM.
 * Times are ms after each case's t0.
 */

export const ROLES = ["root", "tld", "auth"] as const;
export type Role = (typeof ROLES)[number];
/** Answer for api.app.test: 0 is a (10.88.0.11), 1 is b (10.88.0.12). */
export const A = 0;
export const B = 1;

/** [label, sent at ms, dig's query time ms]. */
export type RecordedDig = readonly [string, number, number];
/** [received at ms, server index in ROLES, "name type"]. */
export type RecordedUpstream = readonly [number, number, string];
/** [at ms, server answered (A or B), TTL seconds dig showed]. */
export type RecordedPoll = readonly [number, number, number];
/** [at ms, server answered (A or B)]. */
export type RecordedLook = readonly [number, number];

export interface RecordedLookup {
  readonly tool: string;
  readonly name: string;
  readonly at: number;
  /** "name type" of every query the lookup sent to the resolver, in log order. */
  readonly queries: readonly string[];
}

export interface RecordedData {
  readonly date: string;
  readonly bind: string;
  readonly unbound: string;
  readonly go: string;
  readonly java: string;
  readonly walk: {
    readonly digs: readonly RecordedDig[];
    readonly upstream: readonly RecordedUpstream[];
  };
  readonly stale: {
    readonly ttl: number;
    readonly resolver: readonly RecordedPoll[];
    readonly auth: readonly RecordedLook[];
    readonly go: readonly RecordedLook[];
    readonly java: readonly RecordedLook[];
    /** Queries each client sent to the resolver during the run. */
    readonly asked: { readonly go: number; readonly java: number };
    readonly javaConfig: string;
  };
  readonly negative: {
    readonly soaTtl: number;
    readonly soaMinimum: number;
    /** [sent at ms, query time ms] of the first lookup, which got NXDOMAIN. */
    readonly first: readonly [number, number];
    /** [at ms, 1 when the name was found, TTL seconds dig showed]. */
    readonly resolver: readonly (readonly [number, number, number])[];
    readonly auth: readonly (readonly [number, number])[];
    /** When the resolver asked the authoritative server for new.app.test. */
    readonly upstream: readonly number[];
  };
  readonly ndots: readonly RecordedLookup[];
}

/* ---------- Walk: the cold lookup and the cache ---------- */

export const digOf = (data: RecordedData, label: string): RecordedDig => {
  const found = data.walk.digs.find((dig) => dig[0] === label);
  if (!found) throw new Error(`no recorded dig ${label}`);
  return found;
};

/** Upstream queries the resolver sent while the dig `label` was waiting for its answer. */
export function upstreamOf(data: RecordedData, label: string): RecordedUpstream[] {
  const [, at, ms] = digOf(data, label);
  return data.walk.upstream.filter((query) => query[0] >= at && query[0] <= at + ms + 5);
}

/** How many queries each server got during the dig `label`: [root, tld, auth]. */
export const perServer = (data: RecordedData, label: string): number[] =>
  ROLES.map((_, index) => upstreamOf(data, label).filter((query) => query[1] === index).length);

/* ---------- Changes the caches hide ---------- */

/** First time at or after the change that `series` shows `value`, or null. */
export function firstAt<T extends readonly [number, number, ...unknown[]]>(
  series: readonly T[],
  value: number,
): number | null {
  return series.find((item) => item[0] >= 0 && item[1] === value)?.[0] ?? null;
}

/** First lookup a client made, the moment its own cache started. */
export const firstLook = (series: readonly RecordedLook[]): number => series[0]?.[0] ?? 0;

/** The model's negative TTL for the lab zone (RFC 2308: the lesser of SOA TTL and MINIMUM). */
export const modelNegativeTtl = (data: RecordedData): number =>
  negativeTtl(data.negative.soaTtl, data.negative.soaMinimum);

/* ---------- ndots ---------- */

export const lookupOf = (data: RecordedData, tool: string, name: string): RecordedLookup => {
  const found = data.ndots.find((lookup) => lookup.tool === tool && lookup.name === name);
  if (!found) throw new Error(`no recorded lookup ${tool} ${name}`);
  return found;
};

/** The pod's resolv.conf in the ndots case (research/verify/dns-resolution/lab/resolv-pod.conf). */
export const POD_SEARCH = ["default.svc.cluster.local", "svc.cluster.local", "cluster.local"];
export const POD_NDOTS = 5;

/** Names the snippet's search rule tries for `name` with the pod's resolv.conf, in order. */
export const modelCandidates = (name: string): string[] =>
  searchCandidates(name, POD_SEARCH, POD_NDOTS);

/** Distinct names a recorded lookup asked for, in the order they first appear. */
export const namesAsked = (lookup: RecordedLookup): string[] => [
  ...new Set(lookup.queries.map((query) => query.split(" ")[0] ?? "")),
];

/* ---------- Scenes ---------- */

export type SceneId = "walk" | "cached" | "stale" | "negative" | "client" | "ndots";
export const SCENE_IDS: readonly SceneId[] = [
  "walk",
  "cached",
  "stale",
  "negative",
  "client",
  "ndots",
];

export type Outcome =
  "walked-down" | "from-cache" | "old-until-ttl" | "missing-until-ttl" | "jvm-later" | "amplified";

/** How each scene ends, as its chapter tells it, checked against the recorded runs. */
export function outcomeOf(data: RecordedData, scene: SceneId): Outcome | "unexpected" {
  switch (scene) {
    case "walk": {
      const order = upstreamOf(data, "cold").map((query) => query[1]);
      const sorted = order.every((role, index) => index === 0 || role >= (order[index - 1] ?? 0));
      return sorted && perServer(data, "cold").every((count) => count > 0)
        ? "walked-down"
        : "unexpected";
    }
    case "cached": {
      const [root, tld, auth] = perServer(data, "sibling");
      return upstreamOf(data, "warm").length === 0 &&
        upstreamOf(data, "warm2").length === 0 &&
        root === 0 &&
        tld === 0 &&
        auth === 1
        ? "from-cache"
        : "unexpected";
    }
    case "stale": {
      const auth = firstAt(data.stale.auth, B);
      const resolver = firstAt(data.stale.resolver, B);
      return auth !== null &&
        resolver !== null &&
        resolver > auth + 1_000 &&
        resolver <= data.stale.ttl * 1000
        ? "old-until-ttl"
        : "unexpected";
    }
    case "negative": {
      const auth = firstAt(data.negative.auth, 1);
      const resolver = firstAt(data.negative.resolver, 1);
      const cachedUntil = data.negative.first[0] + modelNegativeTtl(data) * 1000;
      return auth !== null &&
        resolver !== null &&
        resolver > auth + 1_000 &&
        Math.abs(resolver - cachedUntil) < 1_000 &&
        data.negative.upstream.filter((at) => at >= 0).length === 1
        ? "missing-until-ttl"
        : "unexpected";
    }
    case "client": {
      const resolver = firstAt(data.stale.resolver, B) ?? Infinity;
      const go = firstAt(data.stale.go, B) ?? Infinity;
      const java = firstAt(data.stale.java, B) ?? Infinity;
      return go - resolver < 500 && java - resolver > 10_000 ? "jvm-later" : "unexpected";
    }
    case "ndots": {
      const short = lookupOf(data, "go", "api.app.test");
      const full = lookupOf(data, "go", "api.app.test.");
      return short.queries.length > full.queries.length * 2 ? "amplified" : "unexpected";
    }
  }
}
