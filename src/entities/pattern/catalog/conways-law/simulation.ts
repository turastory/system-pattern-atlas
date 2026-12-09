/*
 * The scenes replay the recorded runs (recordedRuns.ts) of a model of Conway's argument: the same
 * 300 feature requests built by different organizations. Nothing here is random; the edges of the
 * built system light up in the order they are drawn.
 *
 * Thumbnail scenario (THUMBNAIL): the nine functions sit in a 3 x 3 grid. First the teams are the
 * rows (ui, api, db) and the blue published interfaces run between rows; then the teams become
 * the columns (catalog, order, payment) and the blue interfaces run between columns. The viewer
 * should notice that the interfaces move with the team boundaries.
 */
import {
  domainOf,
  layerOf,
  RECORDED,
  type Dep,
  type Fn,
  type OrgId,
  type OrgRun,
} from "@/entities/pattern/catalog/conways-law/recordedRuns";
import { propagationCost } from "@/snippets/conways-law/conway";

export type SceneId = "layer" | "domain" | "detour" | "chat" | "reorg";
export type Grouping = "layer" | "domain";
export type EdgeKind = "internal" | "interface" | "detour" | "mismatch" | "violation";

export interface SceneSetup {
  readonly org: OrgId;
  readonly grouping: Grouping;
  readonly teams: readonly string[];
  /** Team pairs with a channel. `chat` marks the one the org chart does not show. */
  readonly channels: readonly { readonly a: string; readonly b: string; readonly chat?: boolean }[];
}

const LAYER_TEAMS = ["ui", "api", "db"] as const;
const DOMAIN_TEAMS = ["catalog", "order", "payment"] as const;
const DOMAIN_CHANNELS = [
  { a: "catalog", b: "order" },
  { a: "order", b: "payment" },
];

export const SCENES: Record<SceneId, SceneSetup> = {
  layer: {
    org: "layer",
    grouping: "layer",
    teams: LAYER_TEAMS,
    channels: [
      { a: "ui", b: "api" },
      { a: "api", b: "db" },
    ],
  },
  domain: { org: "domain", grouping: "domain", teams: DOMAIN_TEAMS, channels: DOMAIN_CHANNELS },
  detour: { org: "domain", grouping: "domain", teams: DOMAIN_TEAMS, channels: DOMAIN_CHANNELS },
  chat: {
    org: "domainChat",
    grouping: "domain",
    teams: DOMAIN_TEAMS,
    channels: [...DOMAIN_CHANNELS, { a: "catalog", b: "payment", chat: true }],
  },
  reorg: { org: "reorg", grouping: "domain", teams: DOMAIN_TEAMS, channels: DOMAIN_CHANNELS },
};

export function runOf(scene: SceneId): OrgRun {
  return RECORDED.runs[SCENES[scene].org];
}

export function teamOf(grouping: Grouping, fn: Fn): string {
  return grouping === "layer" ? layerOf(fn) : domainOf(fn);
}

function talks(setup: SceneSetup, a: string, b: string): boolean {
  return setup.channels.some((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a));
}

/** The call the domain organization routed through the order team for payment to reach catalog. */
export const DETOUR_EDGE: Dep = ["payment/api", "order/api"];

/** How a scene colours one dependency of the built system. */
export function edgeKind(scene: SceneId, [from, to]: Dep): EdgeKind {
  const setup = SCENES[scene];
  const a = teamOf(setup.grouping, from);
  const b = teamOf(setup.grouping, to);
  if (scene === "reorg") {
    // Built while the layer teams owned the code: internal to the api team then.
    const builtByLayerTeams = RECORDED.runs.layer.edges.some(([x, y]) => x === from && y === to);
    if (a !== b && builtByLayerTeams && layerOf(from) === layerOf(to))
      return talks(setup, a, b) ? "mismatch" : "violation";
  }
  if (a === b) return "internal";
  if ((scene === "detour" || scene === "reorg") && from === DETOUR_EDGE[0] && to === DETOUR_EDGE[1])
    return "detour";
  return "interface";
}

export function countKinds(scene: SceneId): Record<EdgeKind, number> {
  const counts: Record<EdgeKind, number> = {
    internal: 0,
    interface: 0,
    detour: 0,
    mismatch: 0,
    violation: 0,
  };
  for (const dep of runOf(scene).edges) counts[edgeKind(scene, dep)]++;
  return counts;
}

/** Propagation cost recomputed from the recorded edges with the site snippet. */
export function recomputedCost(scene: SceneId): number {
  const fns = [...new Set(RECORDED.runs.oneTeam.edges.flat())];
  return propagationCost(
    fns,
    runOf(scene).edges.map(([from, to]) => ({ from, to })),
  );
}

export const THUMBNAIL = { periodMs: 7_000, stillAtMs: 6_000 } as const;

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { layer, domain, domainChat, reorg } = RECORDED.runs;
  const has = (edges: readonly Dep[], dep: Dep) =>
    edges.some(([a, b]) => a === dep[0] && b === dep[1]);
  switch (scene) {
    case "layer":
      return ok(
        layer.violations === 0 &&
          layer.singleTeamShare === 0 &&
          !layer.edges.some(([a, b]) => layerOf(a) === "ui" && layerOf(b) === "db") &&
          countKinds("layer").interface === layer.published,
      );
    case "domain":
      return ok(
        domain.handoffsPerFeature < layer.handoffsPerFeature / 5 &&
          countKinds("domain").interface === domain.published,
      );
    case "detour":
      return ok(
        domain.detours > 0 &&
          has(domain.edges, DETOUR_EDGE) &&
          !has(domain.edges, ["payment/api", "catalog/api"]) &&
          domain.propagationCost > domainChat.propagationCost,
      );
    case "chat":
      return ok(domainChat.detours === 0 && has(domainChat.edges, ["payment/api", "catalog/api"]));
    case "reorg": {
      const kinds = countKinds("reorg");
      return ok(
        kinds.mismatch + kinds.violation === reorg.mismatchedEdges &&
          kinds.violation === reorg.violations &&
          reorg.mismatchFeatures > 0,
      );
    }
  }
}
