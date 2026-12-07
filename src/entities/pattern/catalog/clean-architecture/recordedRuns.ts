/*
 * The clean-architecture runs recorded by research/verify/clean-architecture/run.sh on 2026-12-07
 * (go1.26.0, golangci-lint 2.15.0, on one machine, no Docker), copied from
 * site/evidence/verify/clean-architecture/results.tsv. recordedRuns.test.ts checks every number
 * against that file.
 *
 * Thumbnail scenario (THUMBNAIL_SCENARIO): four concentric circles with a package dot in each.
 * First a change lands in the outer storage adapter and only it and the web package rerun their
 * tests; then a change lands in the entity at the centre and four of the six rerun. The viewer
 * should notice that changes spread outward, never inward.
 */

export const CLEAN_PACKAGES = [
  "entity",
  "usecase",
  "adapter/gateway",
  "adapter/controller",
  "adapter/presenter",
  "framework/web",
] as const;
export type CleanPackage = (typeof CLEAN_PACKAGES)[number];

export const LAYERED_PACKAGES = ["web", "service", "storage"] as const;
export type LayeredPackage = (typeof LAYERED_PACKAGES)[number];

/** Direct imports inside the module, read from the lab's source files. */
export const CLEAN_IMPORTS: Readonly<Record<CleanPackage, readonly CleanPackage[]>> = {
  entity: [],
  usecase: ["entity"],
  "adapter/gateway": ["entity"],
  "adapter/controller": ["usecase"],
  "adapter/presenter": ["entity", "usecase"],
  "framework/web": ["adapter/controller", "adapter/gateway", "adapter/presenter", "usecase"],
};

export const LAYERED_IMPORTS: Readonly<Record<LayeredPackage, readonly LayeredPackage[]>> = {
  web: ["service", "storage"],
  service: ["storage"],
  storage: [],
};

/** Which circle each clean package sits in, from the centre (0) out. */
export const RING: Readonly<Record<CleanPackage, 0 | 1 | 2 | 3>> = {
  entity: 0,
  usecase: 1,
  "adapter/gateway": 2,
  "adapter/controller": 2,
  "adapter/presenter": 2,
  "framework/web": 3,
};

/** One file edited, then `go test ./...` again on a warm cache: the packages that ran again. */
export const RETESTS = {
  layeredStorage: { changed: "storage", reran: ["service", "storage", "web"], total: 3 },
  layeredService: { changed: "service", reran: ["service", "web"], total: 3 },
  cleanGateway: {
    changed: "adapter/gateway",
    reran: ["adapter/gateway", "framework/web"],
    total: 6,
  },
  cleanWeb: { changed: "framework/web", reran: ["framework/web"], total: 6 },
  cleanEntity: {
    changed: "entity",
    reran: ["adapter/presenter", "entity", "framework/web", "usecase"],
    total: 6,
  },
} as const;
export type RetestName = keyof typeof RETESTS;

/** golangci-lint 2.15.0 with the page's golangci.yml. */
export const LINT = {
  version: "2.15.0",
  clean: "0 issues.",
  violations: [
    {
      name: "usecase_imports_gateway",
      file: "create_task.go:6:2",
      importPath: "example.com/tasks/clean/adapter/gateway",
      list: "use-cases",
      desc: "declare a port in usecase and let an adapter implement it",
    },
    {
      name: "entity_json_tags",
      file: "task.go:5:2",
      importPath: "encoding/json",
      list: "entities",
      desc: "storage and wire formats belong to the adapters",
    },
  ],
  /** `go build ./...` on each violating tree. */
  goBuild: "ok",
} as const;

/** Non-test Go files of the create-task flow, counted with go/ast. */
export const SIZE = {
  layered: { files: 3, lines: 98, types: 2, interfaces: 0, mappers: 0 },
  clean: { files: 6, lines: 228, types: 14, interfaces: 3, mappers: 5 },
} as const;

/** Every package whose transitive imports include `name`, itself counted. */
export function dependentsOf(name: CleanPackage): CleanPackage[] {
  const reaches = (from: CleanPackage): boolean =>
    from === name || CLEAN_IMPORTS[from].some((next) => reaches(next));
  return CLEAN_PACKAGES.filter((pkg) => reaches(pkg));
}

export const THUMBNAIL_SCENARIO = {
  beats: ["cleanGateway", "cleanEntity"] as const satisfies readonly RetestName[],
  beatMs: 3_000,
  stillAtMs: 4_800,
} as const;
