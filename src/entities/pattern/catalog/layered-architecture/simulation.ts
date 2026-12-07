import { RECORDED } from "@/entities/pattern/catalog/layered-architecture/recordedRuns";
import {
  gradeOf,
  mayImport,
  type Grade,
  type Layer,
  type Layering,
} from "@/snippets/layered-architecture/members";

/*
 * Thumbnail scenario (the "layered" scene below):
 * - Start: an HTTP handler and a report CLI sit on a business layer, which sits on data access.
 * - Event: each entry point sends a request down through the layers to the database.
 * - Notice: both requests pass the same business box, the one place the grading rule lives.
 */

/**
 * Each chapter scene is a short fixed run over boxes placed in the three layers of the page's
 * TypeScript example (snippets/layered-architecture/members.ts): one beat at a time, a call
 * travelling down a path of boxes, a rule change, a file edited for a new field, an import
 * drawn between layers, or a tool checking that import. Grades come from the example's
 * `gradeOf`; every hop of a call is checked with its `mayImport`. Counts of pass-through
 * methods, edited files and tool results are the recorded runs (recordedRuns.ts).
 */

export type Band = Layer | "db";
export const BANDS: readonly Band[] = ["presentation", "business", "data", "db"];

export interface Box {
  readonly id: string;
  readonly band: Band;
  /** Column and number of columns in the band. */
  readonly col: number;
  readonly cols: number;
  /** Bands the box covers downward (the mixed handler covers all three layers). */
  readonly span?: number;
  /** Copy key of the box name, or a file or method name shown as is. */
  readonly label: string;
}

export type Beat =
  | {
      readonly kind: "call";
      readonly path: readonly string[];
      /** Where a grade is read, and the grade the request returns. */
      readonly grade?: { readonly at: string; readonly value: Grade };
      /** A business method the call passes: `pass` when it only forwards. */
      readonly method?: { readonly id: string; readonly pass: boolean };
    }
  | { readonly kind: "change"; readonly box: string }
  | { readonly kind: "edit"; readonly box: string }
  | { readonly kind: "import"; readonly from: string; readonly to: string }
  | {
      readonly kind: "check";
      readonly tool: "tsc" | "eslint" | "go build" | "depguard";
      readonly caught: boolean;
    };

export interface Scene {
  readonly layering: Layering;
  readonly boxes: readonly Box[];
  readonly beats: readonly Beat[];
}

const box = (id: string, band: Band, col = 0, cols = 1, span?: number): Box => ({
  id,
  band,
  col,
  cols,
  label: id,
  ...(span ? { span } : {}),
});

const NEW_GOLD_AT = 2000;
const POINTS = RECORDED.rule.points;
const before = gradeOf(POINTS);
const after = gradeOf(POINTS, NEW_GOLD_AT);

const METHODS = [
  "getMember",
  "listMembers",
  "createMember",
  "addPoints",
  "renameMember",
  "deleteMember",
];
const PASS: readonly string[] = RECORDED.closed.passThrough;

const closedScene = (): Scene => ({
  layering: "closed",
  boxes: [
    box("controller", "presentation"),
    ...METHODS.map((name, i) => box(name, "business", i, METHODS.length)),
    box("repository", "data"),
    box("db", "db"),
  ],
  beats: METHODS.map((name) => ({
    kind: "call",
    path: ["controller", name, "repository", "db"],
    method: { id: name, pass: PASS.includes(name) },
  })),
});

const openScene = (): Scene => {
  const kept = METHODS.filter((name) => !PASS.includes(name));
  return {
    layering: "open",
    boxes: [
      box("controller", "presentation"),
      // Column 0 stays free: the calls that skip the business layer go down through it.
      ...kept.map((name, i) => box(name, "business", i + 1, kept.length + 1)),
      box("repository", "data"),
      box("db", "db"),
    ],
    beats: METHODS.map((name) =>
      PASS.includes(name)
        ? { kind: "call", path: ["controller", "repository", "db"] }
        : {
            kind: "call",
            path: ["controller", name, "repository", "db"],
            method: { id: name, pass: false },
          },
    ),
  };
};

export const SCENES = {
  mixed: {
    layering: "closed",
    boxes: [
      box("http", "presentation", 0, 2, 3),
      box("cli", "presentation", 1, 2, 3),
      box("db", "db"),
    ],
    beats: [
      { kind: "call", path: ["http", "db"], grade: { at: "http", value: before } },
      { kind: "call", path: ["cli", "db"], grade: { at: "cli", value: before } },
      { kind: "change", box: "http" },
      { kind: "call", path: ["http", "db"], grade: { at: "http", value: after } },
      { kind: "call", path: ["cli", "db"], grade: { at: "cli", value: before } },
    ],
  },
  layered: {
    layering: "closed",
    boxes: [
      box("http", "presentation", 0, 2),
      box("cli", "presentation", 1, 2),
      box("service", "business"),
      box("repository", "data"),
      box("db", "db"),
    ],
    beats: [
      {
        kind: "call",
        path: ["http", "service", "repository", "db"],
        grade: { at: "http", value: before },
      },
      {
        kind: "call",
        path: ["cli", "service", "repository", "db"],
        grade: { at: "cli", value: before },
      },
      { kind: "change", box: "service" },
      {
        kind: "call",
        path: ["http", "service", "repository", "db"],
        grade: { at: "http", value: after },
      },
      {
        kind: "call",
        path: ["cli", "service", "repository", "db"],
        grade: { at: "cli", value: after },
      },
    ],
  },
  closed: closedScene(),
  open: openScene(),
  ripple: {
    layering: "closed",
    boxes: [
      box("memberController.ts", "presentation", 0, 2),
      box("dto.ts", "presentation", 1, 2),
      box("memberService.ts", "business"),
      box("memberRepository.ts", "data"),
      box("db", "db"),
    ],
    beats: [
      { kind: "edit", box: "memberRepository.ts" },
      { kind: "edit", box: "memberService.ts" },
      { kind: "edit", box: "dto.ts" },
      { kind: "edit", box: "memberController.ts" },
      {
        kind: "call",
        path: ["memberController.ts", "memberService.ts", "memberRepository.ts", "db"],
      },
    ],
  },
  guard: {
    layering: "closed",
    boxes: [
      box("memberController.ts", "presentation", 0, 2),
      box("dto.ts", "presentation", 1, 2),
      box("memberService.ts", "business"),
      box("memberRepository.ts", "data"),
    ],
    beats: [
      { kind: "import", from: "memberRepository.ts", to: "dto.ts" },
      { kind: "check", tool: "tsc", caught: RECORDED.upward.tscErrors > 0 },
      { kind: "check", tool: "eslint", caught: RECORDED.upward.eslintErrors > 0 },
      { kind: "check", tool: "go build", caught: RECORDED.upward.goBuild !== "ok" },
      { kind: "check", tool: "depguard", caught: RECORDED.upward.goLint.includes("(depguard)") },
    ],
  },
} as const satisfies Record<string, Scene>;

export type SceneId = keyof typeof SCENES;
export const THUMBNAIL_SCENE: SceneId = "layered";

/* ---------- Reading a scene ---------- */

const bandOf = (scene: Scene, id: string): Band | undefined =>
  scene.boxes.find((item) => item.id === id)?.band;

/** Whether every hop of a path goes into a layer the layering lets it import. */
export function hopsAllowed(scene: Scene, path: readonly string[]): boolean {
  return path.slice(1).every((id, i) => {
    const from = bandOf(scene, path[i] ?? "");
    const to = bandOf(scene, id);
    if (!from || !to) return false;
    if (to === "db" || from === "db") return true;
    return mayImport(from, to, scene.layering);
  });
}

/** What the run has shown after `done` beats. */
export interface State {
  /** Last grade read at each entry box. */
  readonly grades: Readonly<Record<string, Grade>>;
  /** Boxes whose copy of the rule was changed. */
  readonly changed: readonly string[];
  /** Business methods called so far, and whether each only forwarded. */
  readonly methods: Readonly<Record<string, boolean>>;
  /** Calls that skipped the business layer. */
  readonly skips: number;
  readonly edited: readonly string[];
  readonly imports: readonly { readonly from: string; readonly to: string }[];
  readonly checks: readonly { readonly tool: string; readonly caught: boolean }[];
}

export function stateAt(scene: Scene, done: number): State {
  const grades: Record<string, Grade> = {};
  const changed: string[] = [];
  const methods: Record<string, boolean> = {};
  const edited: string[] = [];
  const imports: { from: string; to: string }[] = [];
  const checks: { tool: string; caught: boolean }[] = [];
  let skips = 0;
  for (const beat of scene.beats.slice(0, done)) {
    if (beat.kind === "call") {
      if (beat.grade) grades[beat.grade.at] = beat.grade.value;
      if (beat.method) methods[beat.method.id] = beat.method.pass;
      if (
        bandOf(scene, beat.path[0] ?? "") === "presentation" &&
        bandOf(scene, beat.path[1] ?? "") === "data"
      )
        skips++;
    }
    if (beat.kind === "change") changed.push(beat.box);
    if (beat.kind === "edit") edited.push(beat.box);
    if (beat.kind === "import") imports.push({ from: beat.from, to: beat.to });
    if (beat.kind === "check") checks.push({ tool: beat.tool, caught: beat.caught });
  }
  return { grades, changed, methods, skips, edited, imports, checks };
}

export type Outcome = "mismatch" | "one-place" | "pass-through" | "skipped" | "rippled" | "caught";

/** How each scene ends, as its chapter tells it. */
export function outcomeOf(id: SceneId): Outcome | "unexpected" {
  const scene: Scene = SCENES[id];
  const end = stateAt(scene, scene.beats.length);
  const calls = scene.beats.filter((beat) => beat.kind === "call");
  const legal = calls.every((beat) => hopsAllowed(scene, beat.path));
  switch (id) {
    case "mixed":
      return end.grades.http !== end.grades.cli ? "mismatch" : "unexpected";
    case "layered":
      return legal && end.grades.http === after && end.grades.cli === after
        ? "one-place"
        : "unexpected";
    case "closed": {
      const passed = Object.values(end.methods).filter(Boolean).length;
      return legal && passed === PASS.length && end.skips === 0 ? "pass-through" : "unexpected";
    }
    case "open": {
      const passed = Object.values(end.methods).filter(Boolean).length;
      const closedToo = calls.every((beat) =>
        hopsAllowed({ ...scene, layering: "closed" }, beat.path),
      );
      return legal && !closedToo && passed === 0 && end.skips === PASS.length
        ? "skipped"
        : "unexpected";
    }
    case "ripple":
      return legal && end.edited.length === RECORDED.field.layeredFilesEdited.length
        ? "rippled"
        : "unexpected";
    case "guard": {
      const upward = end.imports.every((edge) => !hopsAllowed(scene, [edge.from, edge.to]));
      const caught = end.checks.filter((check) => check.caught).map((check) => check.tool);
      return upward && caught.join() === "eslint,depguard" ? "caught" : "unexpected";
    }
  }
}

export const GRADES = { before, after, points: POINTS, newGoldAt: NEW_GOLD_AT } as const;
