// Values copied from the recorded runs in evidence/verify/abstract-factory/results.tsv
// (research/verify/abstract-factory/run.sh, 2026-12-07, one machine, no Docker). The lab in
// research/verify/abstract-factory/lab has one media module in six states: setup picks a backend
// per product from its own setting ("perproduct") or one family through an infra.Factory
// ("factory"), each before and after adding a family (memory) and then a product kind
// (StatusCache). recordedRuns.test.ts checks every value against that file.

export type Variant = "perproduct" | "factory";
export type Change = "family" | "kind";

/** One mixrun config: the backends it names and how the 20 jobs ended. */
export interface MixRun {
  readonly config: string;
  readonly blob: "cloud" | "local";
  readonly queue: "cloud" | "local";
  readonly ok: number;
  readonly failed: number;
}

/** A file one change touched; `created` when the change added it. */
export interface FileDiff {
  readonly file: string;
  readonly created: boolean;
  readonly added: number;
  readonly removed: number;
}

export const RECORDED = {
  date: "2026-12-07",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  checkJsonschema: "0.40.0",
  uploads: 20,
  /** Two hosts, same config on both; host a takes every upload, the workers take turns. */
  mixrun: {
    perproduct: [
      { config: "blob-cloud.queue-cloud", blob: "cloud", queue: "cloud", ok: 20, failed: 0 },
      { config: "blob-cloud.queue-local", blob: "cloud", queue: "local", ok: 20, failed: 0 },
      { config: "blob-local.queue-cloud", blob: "local", queue: "cloud", ok: 10, failed: 10 },
      { config: "blob-local.queue-local", blob: "local", queue: "local", ok: 20, failed: 0 },
    ],
    factory: [
      { config: "family-cloud", blob: "cloud", queue: "cloud", ok: 20, failed: 0 },
      { config: "family-local", blob: "local", queue: "local", ok: 20, failed: 0 },
    ],
  } satisfies Record<Variant, readonly MixRun[]>,
  /** Settings in setup.go, the combinations a config can ask for, and how many mix families. */
  choices: {
    perproductBefore: { settings: 2, combos: 4, mixed: 2 },
    perproductFamily: { settings: 2, combos: 9, mixed: 6 },
    perproductKind: { settings: 3, combos: 27, mixed: 24 },
    factoryBefore: { settings: 1, combos: 2, mixed: 0 },
    factoryFamily: { settings: 1, combos: 3, mixed: 0 },
    factoryKind: { settings: 1, combos: 3, mixed: 0 },
  },
  /** git diff --numstat; "family" from before, "kind" from the family state. */
  change: {
    perproduct: {
      family: [
        { file: "infra/memory/blob.go", created: true, added: 32, removed: 0 },
        { file: "infra/memory/queue.go", created: true, added: 29, removed: 0 },
        { file: "setup/setup.go", created: false, added: 5, removed: 0 },
      ],
      kind: [
        { file: "app/app.go", created: false, added: 4, removed: 2 },
        { file: "app/app_test.go", created: false, added: 1, removed: 1 },
        { file: "configs/blob-cloud.queue-cloud.json", created: false, added: 1, removed: 1 },
        { file: "configs/blob-cloud.queue-local.json", created: false, added: 1, removed: 1 },
        { file: "configs/blob-local.queue-cloud.json", created: false, added: 1, removed: 1 },
        { file: "configs/blob-local.queue-local.json", created: false, added: 1, removed: 1 },
        { file: "infra/cloud/cache.go", created: true, added: 17, removed: 0 },
        { file: "infra/endpoint.go", created: false, added: 17, removed: 1 },
        { file: "infra/infra.go", created: false, added: 6, removed: 0 },
        { file: "infra/local/cache.go", created: true, added: 28, removed: 0 },
        { file: "infra/memory/cache.go", created: true, added: 25, removed: 0 },
        { file: "setup/setup.go", created: false, added: 19, removed: 2 },
      ],
    },
    factory: {
      family: [
        { file: "infra/memory/blob.go", created: true, added: 32, removed: 0 },
        { file: "infra/memory/factory.go", created: true, added: 9, removed: 0 },
        { file: "infra/memory/queue.go", created: true, added: 29, removed: 0 },
        { file: "setup/setup.go", created: false, added: 3, removed: 0 },
      ],
      kind: [
        { file: "app/app.go", created: false, added: 4, removed: 2 },
        { file: "infra/cloud/cache.go", created: true, added: 17, removed: 0 },
        { file: "infra/cloud/factory.go", created: false, added: 3, removed: 2 },
        { file: "infra/endpoint.go", created: false, added: 17, removed: 1 },
        { file: "infra/infra.go", created: false, added: 7, removed: 0 },
        { file: "infra/local/cache.go", created: true, added: 28, removed: 0 },
        { file: "infra/local/factory.go", created: false, added: 3, removed: 2 },
        { file: "infra/memory/cache.go", created: true, added: 25, removed: 0 },
        { file: "infra/memory/factory.go", created: false, added: 3, removed: 2 },
        { file: "setup/setup.go", created: false, added: 1, removed: 1 },
      ],
    },
  } satisfies Record<Variant, Record<Change, readonly FileDiff[]>>,
  /** factory-kind with memory.Factory's StatusCache method removed. */
  probe: { buildExit: 1, missingMethodErrors: 1 },
  /** check-jsonschema with the page's infra.schema.json. */
  schema: {
    factory: { valid: 2, invalid: 0 },
    perproduct: { valid: 0, invalid: 4 },
    probe: { valid: 1, invalid: 2 },
  },
} as const;

/** Probe configs in research/verify/abstract-factory/probe-configs, valid first. */
export const PROBE_CONFIGS = [
  { name: "family-memory", valid: true },
  { name: "family-plus-blob", valid: false },
  { name: "unknown-family", valid: false },
] as const;

export const isFactoryFile = (diff: FileDiff): boolean =>
  !diff.created && diff.file.endsWith("/factory.go");
