import { FAKES, RECORDED } from "@/entities/pattern/catalog/solid/recordedRuns";
import type { Tone } from "@/shared/sim/palette";
import { BoundedStore, CONTRACT, MapStore, storeContract } from "@/snippets/solid/solid";

/*
 * Thumbnail scenario (one row per principle):
 * - Start: the five letters S, O, L, I, D, each with the recorded count before and after.
 * - Event: the rows fill in one by one, the "before" bar then the "after" bar.
 * - Notice: tests rerun 4 vs 2, existing files edited 1 vs 0, contract failures caught 0 vs 1,
 *   unused stub methods 19 vs 0, packages pulled in 164 vs 60.
 */

/**
 * Each chapter's scene is a short fixed timeline of frames, one per beat: rows of cells with an
 * optional value at the end. The frames replay the recorded Go runs (recordedRuns.ts); the
 * store contract rows also run the page's TypeScript example (snippets/solid/solid.ts) and must
 * agree with the Go run.
 */

export type SceneId = "srp" | "ocp" | "lsp" | "isp" | "dip";
export const SCENE_IDS: readonly SceneId[] = ["srp", "ocp", "lsp", "isp", "dip"];

export type RowId =
  | "mixedFormat"
  | "splitFormat"
  | "mixedTax"
  | "splitTax"
  | "switch"
  | "registry"
  | "mapContract"
  | "boundedContract"
  | "mapSessions"
  | "boundedSessions"
  | `fat-${(typeof FAKES)[number]}`
  | `split-${(typeof FAKES)[number]}`
  | "direct"
  | "inverted";

export type RowValue =
  | { readonly kind: "ratio"; readonly n: number; readonly total: number; readonly tone: Tone }
  | { readonly kind: "edited"; readonly n: number; readonly tone: Tone }
  | { readonly kind: "methods"; readonly n: number; readonly tone: Tone }
  | { readonly kind: "build"; readonly ok: boolean; readonly tone: Tone }
  | { readonly kind: "deps"; readonly n: number; readonly tone: Tone };

export interface RowView {
  readonly id: RowId;
  readonly slots: number;
  readonly cells: readonly Tone[];
  readonly value?: RowValue;
}

export interface Frame {
  readonly rows: readonly RowView[];
}

/* ---------- srp: which of the four tests go test runs again after each change ---------- */

function srpFrames(): Frame[] {
  const { srp } = RECORDED;
  const tests = srp.tests;
  const row = (id: RowId, rerun: number, shown: boolean): RowView => ({
    id,
    slots: tests,
    // cached tests stay empty; the rerun ones are the last `rerun` cells (the changed package)
    cells: shown
      ? Array.from({ length: tests }, (_, i) => (i >= tests - rerun ? "block" : "idle"))
      : [],
    value: shown ? { kind: "ratio", n: rerun, total: tests, tone: "block" } : undefined,
  });
  return [
    {
      rows: [
        row("mixedFormat", srp.format.mixedRerun, true),
        row("splitFormat", srp.format.splitRerun, false),
        row("mixedTax", srp.tax.mixedRerun, false),
        row("splitTax", srp.tax.splitRerun, false),
      ],
    },
    {
      rows: [
        row("mixedFormat", srp.format.mixedRerun, true),
        row("splitFormat", srp.format.splitRerun, true),
        row("mixedTax", srp.tax.mixedRerun, false),
        row("splitTax", srp.tax.splitRerun, false),
      ],
    },
    {
      rows: [
        row("mixedFormat", srp.format.mixedRerun, true),
        row("splitFormat", srp.format.splitRerun, true),
        row("mixedTax", srp.tax.mixedRerun, true),
        row("splitTax", srp.tax.splitRerun, false),
      ],
    },
    {
      rows: [
        row("mixedFormat", srp.format.mixedRerun, true),
        row("splitFormat", srp.format.splitRerun, true),
        row("mixedTax", srp.tax.mixedRerun, true),
        row("splitTax", srp.tax.splitRerun, true),
      ],
    },
  ];
}

/* ---------- ocp: the files of each package after a TSV format is added ---------- */

/** Files of a package after the change, in order: untouched, edited, then added. */
export function ocpFiles(shape: "switch" | "registry"): { name: string; tone: Tone }[] {
  const o = RECORDED.ocp[shape];
  const edited: readonly string[] = o.edited;
  return [
    ...o.before.filter((f) => !edited.includes(f)).map((name) => ({ name, tone: "on" as Tone })),
    ...edited.map((name) => ({ name, tone: "block" as Tone })),
    ...o.added.map((name) => ({ name, tone: "probe" as Tone })),
  ];
}

function ocpFrames(): Frame[] {
  const slots = Math.max(ocpFiles("switch").length, ocpFiles("registry").length);
  const row = (shape: "switch" | "registry", shown: boolean): RowView => ({
    id: shape,
    slots,
    cells: shown ? ocpFiles(shape).map((f) => f.tone) : [],
    value: shown
      ? {
          kind: "edited",
          n: RECORDED.ocp[shape].edited.length,
          tone: RECORDED.ocp[shape].edited.length > 0 ? "block" : "probe",
        }
      : undefined,
  });
  return [
    { rows: [row("switch", false), row("registry", false)] },
    { rows: [row("switch", true), row("registry", false)] },
    { rows: [row("switch", true), row("registry", true)] },
  ];
}

/* ---------- lsp: the shared contract on two stores, then the sessions caller ---------- */

/** Whether each contract check passed, run on the page's TypeScript example. */
export function contractResults(store: "map" | "bounded"): boolean[] {
  const failed = storeContract(() =>
    store === "map" ? new MapStore() : new BoundedStore(RECORDED.lsp.boundedCap),
  );
  return CONTRACT.map((name) => !failed.includes(name));
}

function lspFrames(): Frame[] {
  const { lsp } = RECORDED;
  const contract = (id: RowId, store: "map" | "bounded", k: number): RowView => {
    const results = contractResults(store).slice(0, k);
    return {
      id,
      slots: CONTRACT.length,
      cells: results.map((ok) => (ok ? "on" : "fail")),
      value:
        k === CONTRACT.length
          ? {
              kind: "ratio",
              n: results.filter(Boolean).length,
              total: CONTRACT.length,
              tone: results.every(Boolean) ? "on" : "fail",
            }
          : undefined,
    };
  };
  const sessions = (id: RowId, loggedIn: number, shown: boolean): RowView => ({
    id,
    slots: lsp.users,
    cells: shown
      ? Array.from({ length: lsp.users }, (_, i) => (i < lsp.users - loggedIn ? "fail" : "on"))
      : [],
    value: shown
      ? { kind: "ratio", n: loggedIn, total: lsp.users, tone: loggedIn < lsp.users ? "fail" : "on" }
      : undefined,
  });
  const frames: Frame[] = [];
  for (let k = 1; k <= CONTRACT.length; k++)
    frames.push({
      rows: [
        contract("mapContract", "map", k),
        contract("boundedContract", "bounded", k),
        sessions("mapSessions", lsp.mapLoggedIn, false),
        sessions("boundedSessions", lsp.boundedLoggedIn, false),
      ],
    });
  frames.push({
    rows: [
      contract("mapContract", "map", CONTRACT.length),
      contract("boundedContract", "bounded", CONTRACT.length),
      sessions("mapSessions", lsp.mapLoggedIn, true),
      sessions("boundedSessions", lsp.boundedLoggedIn, true),
    ],
  });
  return frames;
}

/* ---------- isp: methods each test fake writes, then a new method on the storage ---------- */

function ispFrames(): Frame[] {
  const { isp } = RECORDED;
  const slots = isp.storageMethods;
  const row = (shape: "fat" | "split", fake: (typeof FAKES)[number], step: number): RowView => {
    const methods = isp[shape].methods[fake];
    const stubs = isp[shape].stubs[fake];
    const shown = shape === "fat" ? step >= 1 : step >= 2;
    const broken = shape === "fat" && isp.compactFatBrokenFakes > 0;
    return {
      id: `${shape}-${fake}`,
      slots,
      cells: shown
        ? Array.from({ length: methods }, (_, i) => (i < methods - stubs ? "on" : "block"))
        : [],
      value: !shown
        ? undefined
        : step >= 3
          ? { kind: "build", ok: !broken, tone: broken ? "fail" : "probe" }
          : { kind: "methods", n: methods, tone: stubs > 0 ? "block" : "on" },
    };
  };
  return [1, 2, 3].map((step) => ({
    rows: [
      ...FAKES.map((fake) => row("fat", fake, step)),
      ...FAKES.map((fake) => row("split", fake, step)),
    ],
  }));
}

/* ---------- dip: packages the billing policy pulls in ---------- */

export const DEP_SLOTS = 20;
export const depCells = (deps: number): number =>
  Math.round((deps / RECORDED.dip.directDeps) * DEP_SLOTS);

function dipFrames(): Frame[] {
  const { dip } = RECORDED;
  const row = (id: "direct" | "inverted", deps: number, tone: Tone, shown: boolean): RowView => ({
    id,
    slots: DEP_SLOTS,
    cells: shown ? Array.from({ length: depCells(deps) }, () => tone) : [],
    value: shown ? { kind: "deps", n: deps, tone } : undefined,
  });
  return [
    {
      rows: [
        row("direct", dip.directDeps, "block", true),
        row("inverted", dip.invertedDeps, "probe", false),
      ],
    },
    {
      rows: [
        row("direct", dip.directDeps, "block", true),
        row("inverted", dip.invertedDeps, "probe", true),
      ],
    },
  ];
}

/* ---------- All scenes ---------- */

export function framesOf(id: SceneId): readonly Frame[] {
  switch (id) {
    case "srp":
      return srpFrames();
    case "ocp":
      return ocpFrames();
    case "lsp":
      return lspFrames();
    case "isp":
      return ispFrames();
    case "dip":
      return dipFrames();
  }
}

export type Outcome = "fewer-reruns" | "no-edit" | "contract-caught" | "no-stubs" | "fewer-deps";

export function outcomeOf(id: SceneId): Outcome | "unexpected" {
  const { srp, ocp, lsp, isp, dip } = RECORDED;
  switch (id) {
    case "srp":
      return srp.format.splitRerun < srp.format.mixedRerun ? "fewer-reruns" : "unexpected";
    case "ocp":
      return ocp.registry.edited.length === 0 && ocp.switch.edited.length > 0
        ? "no-edit"
        : "unexpected";
    case "lsp": {
      const ts = contractResults("bounded").filter(Boolean).length;
      return ts === lsp.boundedPassed && contractResults("map").every(Boolean)
        ? "contract-caught"
        : "unexpected";
    }
    case "isp":
      return isp.split.unusedStubs === 0 && isp.compactSplitBrokenFakes === 0
        ? "no-stubs"
        : "unexpected";
    case "dip":
      return dip.invertedDeps < dip.directDeps && !dip.invertedHasNetSmtp
        ? "fewer-deps"
        : "unexpected";
  }
}

/* ---------- Thumbnail: one before and after pair per principle ---------- */

export const THUMB_ROWS = [
  { letter: "S", before: RECORDED.srp.format.mixedRerun, after: RECORDED.srp.format.splitRerun },
  {
    letter: "O",
    before: RECORDED.ocp.switch.edited.length,
    after: RECORDED.ocp.registry.edited.length,
  },
  {
    letter: "L",
    before: 0,
    after: RECORDED.lsp.checks - RECORDED.lsp.boundedPassed,
  },
  { letter: "I", before: RECORDED.isp.fat.unusedStubs, after: RECORDED.isp.split.unusedStubs },
  { letter: "D", before: RECORDED.dip.directDeps, after: RECORDED.dip.invertedDeps },
] as const;
