// Values copied from the recorded runs in evidence/verify/conways-law/results.tsv
// (research/verify/conways-law/run.sh, 2026-12-09, one machine, no Docker). A model, not a
// measurement of real teams: research/verify/conways-law/lab builds the same 300 feature requests
// (seed 1968) for nine functions (catalog, order, payment x ui, api, db) under several
// organizations. A call inside one team becomes an internal dependency, a call between teams with
// a channel a published interface, and a call between teams with none goes through a third team
// (a detour). recordedRuns.test.ts checks every value against that file.

export type Domain = "catalog" | "order" | "payment";
export type Layer = "ui" | "api" | "db";
export type Fn = `${Domain}/${Layer}`;
export type Dep = readonly [Fn, Fn];

export const DOMAINS: readonly Domain[] = ["catalog", "order", "payment"];
export const LAYERS: readonly Layer[] = ["ui", "api", "db"];

export type OrgId = "layer" | "domain" | "domainChat" | "oneTeam" | "reorg";

export interface OrgRun {
  /** Key in results.tsv. */
  readonly key: string;
  readonly features: number;
  readonly teamsPerFeature: number;
  readonly singleTeamShare: number;
  readonly handoffsPerFeature: number;
  readonly internal: number;
  readonly published: number;
  readonly detours: number;
  readonly duplicates: number;
  readonly violations: number;
  readonly propagationCost: number;
  readonly channelsUsed: readonly string[];
  readonly mismatchedEdges: number;
  readonly mismatchFeatures: number;
  readonly edges: readonly Dep[];
}

const DOMAIN_EDGES: readonly Dep[] = [
  ["catalog/api", "catalog/db"],
  ["catalog/ui", "catalog/api"],
  ["catalog/ui", "catalog/db"],
  ["order/api", "catalog/api"],
  ["order/api", "order/db"],
  ["order/api", "payment/api"],
  ["order/ui", "order/api"],
  ["order/ui", "order/db"],
];

export const RECORDED = {
  date: "2026-12-09",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  seed: 1968,
  /** The feature requests every organization built: domains and the calls they needed. */
  features: {
    total: 300,
    catalog: 140,
    order: 103,
    payment: 57,
    uiApi: 257,
    apiDb: 207,
    uiDb: 49,
    cross: 48,
  },
  /** The reorganization happens after this many features. */
  reorgAt: 150,
  runs: {
    layer: {
      key: "cl_layer",
      features: 300,
      teamsPerFeature: 2.63,
      singleTeamShare: 0,
      handoffsPerFeature: 1.63,
      internal: 3,
      published: 6,
      detours: 49,
      duplicates: 0,
      violations: 0,
      propagationCost: 0.3704,
      channelsUsed: ["api-db", "api-ui"],
      mismatchedEdges: 0,
      mismatchFeatures: 0,
      edges: [
        ["catalog/api", "catalog/db"],
        ["catalog/ui", "catalog/api"],
        ["order/api", "catalog/api"],
        ["order/api", "order/db"],
        ["order/api", "payment/api"],
        ["order/ui", "order/api"],
        ["payment/api", "catalog/api"],
        ["payment/api", "payment/db"],
        ["payment/ui", "payment/api"],
      ],
    },
    domain: {
      key: "cl_domain",
      features: 300,
      teamsPerFeature: 1.203,
      singleTeamShare: 0.84,
      handoffsPerFeature: 0.203,
      internal: 9,
      published: 3,
      detours: 13,
      duplicates: 0,
      violations: 0,
      propagationCost: 0.4198,
      channelsUsed: ["catalog-order", "order-payment"],
      mismatchedEdges: 0,
      mismatchFeatures: 0,
      edges: [
        ...DOMAIN_EDGES,
        ["payment/api", "order/api"],
        ["payment/api", "payment/db"],
        ["payment/ui", "payment/api"],
        ["payment/ui", "payment/db"],
      ],
    },
    domainChat: {
      key: "cl_domain+chat",
      features: 300,
      teamsPerFeature: 1.16,
      singleTeamShare: 0.84,
      handoffsPerFeature: 0.16,
      internal: 9,
      published: 3,
      detours: 0,
      duplicates: 0,
      violations: 0,
      propagationCost: 0.3704,
      channelsUsed: ["catalog-order", "catalog-payment", "order-payment"],
      mismatchedEdges: 0,
      mismatchFeatures: 0,
      edges: [
        ...DOMAIN_EDGES,
        ["payment/api", "catalog/api"],
        ["payment/api", "payment/db"],
        ["payment/ui", "payment/api"],
        ["payment/ui", "payment/db"],
      ],
    },
    oneTeam: {
      key: "cl_one-team",
      features: 300,
      teamsPerFeature: 1,
      singleTeamShare: 1,
      handoffsPerFeature: 0,
      internal: 12,
      published: 0,
      detours: 0,
      duplicates: 0,
      violations: 0,
      propagationCost: 0.3704,
      channelsUsed: [],
      mismatchedEdges: 0,
      mismatchFeatures: 0,
      edges: [
        ...DOMAIN_EDGES,
        ["payment/api", "catalog/api"],
        ["payment/api", "payment/db"],
        ["payment/ui", "payment/api"],
        ["payment/ui", "payment/db"],
      ],
    },
    /** Layer teams for the first 150 features, then domain teams for the last 150. */
    reorg: {
      key: "cl_reorg",
      features: 150,
      teamsPerFeature: 1.207,
      singleTeamShare: 0.84,
      handoffsPerFeature: 0.207,
      internal: 9,
      published: 4,
      detours: 7,
      duplicates: 0,
      violations: 1,
      propagationCost: 0.4198,
      channelsUsed: ["catalog-order", "order-payment"],
      mismatchedEdges: 3,
      mismatchFeatures: 24,
      edges: [
        ...DOMAIN_EDGES,
        ["payment/api", "catalog/api"],
        ["payment/api", "order/api"],
        ["payment/api", "payment/db"],
        ["payment/ui", "payment/api"],
        ["payment/ui", "payment/db"],
      ],
    },
  } satisfies Record<OrgId, OrgRun>,
  codeowners: "1.2.1",
} as const;

export const domainOf = (fn: Fn): Domain => fn.split("/")[0] as Domain;
export const layerOf = (fn: Fn): Layer => fn.split("/")[1] as Layer;
