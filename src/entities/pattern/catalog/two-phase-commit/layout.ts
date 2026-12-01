import type { StageCopy } from "@/entities/pattern/catalog/two-phase-commit/copy";
import {
  placeAll,
  polyline,
  textBox,
  textWidth,
  type Candidate,
  type Obstacle,
  type Spot,
} from "@/entities/pattern/catalog/two-phase-commit/placement";
import type { Trace } from "@/entities/pattern/catalog/two-phase-commit/simulation";
import {
  ROWS,
  type Message,
  type Row,
  type Span,
  type Step,
  type TimeMap,
  type WriterCall,
} from "@/entities/pattern/catalog/two-phase-commit/stage";
import { pointAt, type Point } from "@/shared/sim/geometry";

/*
 * The detail stage's two layouts and where its badges and step names go. Kept apart from the
 * component so a test can place every run's labels without rendering.
 */

export type Anchor = "start" | "middle" | "end";

/** Positions for one diagram size. */
export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  readonly text: number;
  readonly glyph: number;
  readonly node: { readonly x: number; readonly w: number; readonly h: number };
  /** Row names drawn above the node instead of inside it. */
  readonly rowLabels: boolean;
  readonly rows: Record<Row, number>;
  readonly plot: { readonly x0: number; readonly x1: number };
  /** Step names stay left of this, clear of the values. */
  readonly labelMaxX: number;
  readonly axisY: number;
  readonly axisText: number;
  readonly badgeR: number;
  readonly packetR: number;
  readonly bar: number;
  /** Short step names (narrow stage). */
  readonly short: boolean;
  readonly value: {
    readonly x: number;
    readonly anchor: Anchor;
    readonly caption: number;
    readonly sizes: Record<Row, number>;
  };
}

/** Wide stage: four rows with their node at the left and their value at the right. */
export function wideLayout(): Layout {
  return {
    width: 1000,
    height: 420,
    font: 14,
    text: 13,
    glyph: 1,
    node: { x: 76, w: 140, h: 62 },
    rowLabels: false,
    rows: { coordinator: 72, "accounts-1": 174, "accounts-2": 266, writer: 358 },
    plot: { x0: 214, x1: 800 },
    labelMaxX: 818,
    axisY: 394,
    axisText: 11,
    badgeR: 11,
    packetR: 6,
    bar: 7,
    short: false,
    value: {
      x: 890,
      anchor: "middle",
      caption: 12,
      sizes: { coordinator: 24, "accounts-1": 30, "accounts-2": 30, writer: 30 },
    },
  };
}

/** Narrow stage: small glyph nodes with the row names above them, values right-aligned. */
export function narrowLayout(): Layout {
  return {
    width: 400,
    height: 372,
    font: 10,
    text: 10,
    glyph: 0.6,
    node: { x: 20, w: 34, h: 28 },
    rowLabels: true,
    rows: { coordinator: 66, "accounts-1": 152, "accounts-2": 232, writer: 316 },
    // The plot starts right of the row names, so the first messages don't cross them.
    plot: { x0: 74, x1: 312 },
    labelMaxX: 336,
    axisY: 348,
    axisText: 9.5,
    badgeR: 7.5,
    packetR: 4.5,
    bar: 5,
    short: true,
    value: {
      x: 396,
      anchor: "end",
      caption: 9.5,
      sizes: { coordinator: 15, "accounts-1": 20, "accounts-2": 20, writer: 20 },
    },
  };
}

/** The step's name beside its badge. */
export function stepName(step: Step, copy: StageCopy, short: boolean): string {
  switch (step.kind) {
    case "prepare":
      return short ? copy.prepareShort : copy.prepare;
    case "vote":
      return step.decision === "abort" ? copy.no : copy.yes;
    case "log":
      return copy.log(step.decision === "commit" ? "COMMIT" : "ABORT");
    case "crash":
      return copy.crash;
    case "restart":
      return copy.restart;
    case "phase2":
      if (step.decision === "commit") return short ? copy.commitShort : copy.commitPrepared;
      return short ? copy.rollbackShort : copy.rollbackPrepared;
    case "wait":
      return short ? copy.waitShort : copy.wait;
    case "granted":
      return short ? copy.grantedShort : copy.granted;
    case "timeout":
      return copy.timeout;
  }
}

export const MONO_STEPS = new Set<Step["kind"]>(["prepare", "vote", "phase2", "timeout"]);

export interface Drawn {
  readonly messages: readonly Message[];
  readonly spans: readonly Span[];
  readonly calls: readonly WriterCall[];
  readonly steps: readonly Step[];
  readonly map: TimeMap;
}

/** Time to x, and the paths of messages and writer calls, for one layout and run. */
export function geometryOf(L: Layout, map: TimeMap) {
  const x = (ms: number) => L.plot.x0 + (L.plot.x1 - L.plot.x0) * map.share(ms);
  const y = L.rows;
  const messagePath = (message: Message): readonly Point[] => [
    [x(message.sentAt), y[message.from as Row]],
    [x(message.arrivesAt), y[message.to as Row]],
  ];
  const callPath = (at: number, direction: WriterCall["direction"]): readonly Point[] =>
    direction === "request"
      ? [
          [x(at), y.writer - L.bar / 2 - 2],
          [x(at), y["accounts-2"] + L.bar / 2 + 3],
        ]
      : [
          [x(at), y["accounts-2"] + L.bar / 2 + 2],
          [x(at), y.writer - L.bar / 2 - 3],
        ];
  return { x, messagePath, callPath };
}

/**
 * Spots for every step badge and name (in step order), then the pg_prepared_xacts tag on
 * accounts-2's in-doubt stretch when there is one.
 */
export function placeLabels(L: Layout, drawn: Drawn, trace: Trace, copy: StageCopy): Spot[] {
  const { x, messagePath, callPath } = geometryOf(L, drawn.map);
  const y = L.rows;
  const obstacles: Obstacle[] = [];
  for (const row of ROWS) {
    obstacles.push(
      ...polyline(
        [
          [L.plot.x0, y[row]],
          [L.plot.x1, y[row]],
        ],
        L.bar / 2,
      ),
    );
    obstacles.push({
      kind: "box",
      box: {
        x0: L.node.x - L.node.w / 2,
        y0: y[row] - L.node.h / 2,
        x1: L.node.x + L.node.w / 2,
        y1: y[row] + L.node.h / 2,
      },
    });
    if (L.rowLabels) {
      const name = rowName(row, copy);
      obstacles.push({
        kind: "box",
        box: textBox(
          2,
          rowLabelY(L, row),
          textWidth(name, L.text, isParticipantRow(row)),
          L.text,
          "start",
        ),
      });
    }
  }
  const lines = new Map<string, Obstacle[]>();
  for (const message of drawn.messages) {
    const line = polyline(messagePath(message), L.packetR);
    lines.set(message.id, line);
    obstacles.push(...line);
  }
  for (const call of drawn.calls) obstacles.push(...polyline(callPath(call.at, call.direction), 1));
  const crash = trace.events.find((event) => event.kind === "crash");
  const logged = trace.events.find((event) => event.kind === "log-decision");
  if (crash) obstacles.push({ kind: "circle", c: [x(crash.at), y.coordinator], r: L.packetR + 2 });
  if (logged) obstacles.push({ kind: "circle", c: [x(logged.at), y.coordinator], r: 5 });

  const gap = L.badgeR + 5;
  const rowOffset = L.bar / 2 + L.badgeR + 4;
  const items: { candidates: Candidate[]; own?: Obstacle[] }[] = drawn.steps.map((step) => {
    const name = stepName(step, copy, L.short);
    const width = textWidth(name, L.text, MONO_STEPS.has(step.kind));
    const at = (badge: Point, label: Point, anchor: Anchor): Candidate => ({
      badge,
      r: L.badgeR,
      label,
      anchor,
      width,
      size: L.text,
    });
    const offset = L.badgeR + L.text * 0.62 + 3;
    const around = ([bx, by]: Point): Candidate[] => [
      at([bx, by], [bx + gap, by], "start"),
      at([bx, by], [bx - gap, by], "end"),
      at([bx, by], [bx, by - offset], "middle"),
      at([bx, by], [bx, by + offset], "middle"),
    ];
    /** Badges beside a row at `ms`, nearest first: above, below, then two above, nudged sideways. */
    const onRow = (row: Row, ms: number): Candidate[] =>
      [0, 1, -1, 2, -2, 3, 4, 5, 6, 7].flatMap((shift) =>
        [-1, 1, -2].flatMap((level) =>
          around([
            x(ms) + shift * (2 * L.badgeR + 4),
            y[row] + Math.sign(level) * rowOffset + (level === -2 ? -(2 * L.badgeR + 6) : 0),
          ]),
        ),
      );
    if (step.message) {
      const path = messagePath(step.message);
      // On the message first; beside the sender's row when the lines are too dense there.
      return {
        candidates: [
          ...[0.32, 0.5, 0.2, 0.66, 0.8].flatMap((share) => around(pointAt(path, share))),
          ...onRow(step.message.from as Row, step.message.sentAt),
        ],
        own: (step.group ?? [step.message]).flatMap((message) => lines.get(message.id) ?? []),
      };
    }
    return { candidates: onRow(step.row, step.at) };
  });
  const tag = drawn.spans.find((span) => span.row === "accounts-2" && span.kind === "in-doubt");
  if (tag) {
    const size = L.text - 1;
    const width = textWidth(copy.preparedRow, size, true);
    const from = x(tag.from);
    const to = x(tag.to);
    const below = y["accounts-2"] + L.bar / 2 + size * 0.62 + 4;
    const above = y["accounts-2"] - L.bar / 2 - size * 0.62 - 4;
    items.push({
      candidates: [0.5, 0.35, 0.65, 0.2, 0.8].flatMap((share): Candidate[] =>
        [below, above].map((ty) => ({
          badge: null,
          r: 0,
          label: [from + (to - from) * share, ty],
          anchor: "middle",
          width,
          size,
        })),
      ),
    });
  }
  const area = { x0: L.node.x + L.node.w / 2 + 4, y0: 2, x1: L.labelMaxX, y1: L.axisY - 2 };
  return placeAll(items, obstacles, area, 2);
}

/** Where a row's name sits on the narrow stage: above its node, clear of the countdown ring. */
export const rowLabelY = (L: Layout, row: Row) => L.rows[row] - L.node.h / 2 - 15;

export const isParticipantRow = (row: Row) => row !== "coordinator" && row !== "writer";

export function rowName(row: Row, copy: StageCopy): string {
  if (row === "coordinator") return copy.coordinator;
  if (row === "writer") return copy.writer;
  return row;
}
