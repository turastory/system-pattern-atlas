import type { Session } from "@/entities/pattern/catalog/isolation-levels/stage";
import {
  ANOMALIES,
  ISOLATION_LEVELS,
  type Anomaly,
  type Database,
  type IsolationLevel,
} from "@/entities/pattern/catalog/isolation-levels/simulation";
import type { Point } from "@/shared/sim/geometry";

/*
 * Positions for the two stage sizes, in diagram units. The wide stage puts the replayed run at
 * the top left, the outcome at the top right and the outcome table under both, levels as rows
 * like the ANSI table. The narrow stage stacks run, outcome and table, and turns the table so
 * the anomalies are rows.
 */

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface MatrixLayout {
  /** Levels run down (wide, like the ANSI table) or across (narrow). */
  readonly levelsDown: boolean;
  /** The block of one level and anomaly; it holds a PostgreSQL and a MySQL cell. */
  readonly pair: (level: IsolationLevel, anomaly: Anomaly) => Box;
  /** One engine's cell inside a pair. */
  readonly cell: (level: IsolationLevel, anomaly: Anomaly, db: Database) => Box;
  readonly cellFont: number;
  /** Row heads (level names or anomaly names). */
  readonly rowHead: { readonly x: number; readonly size: number };
  /** Column heads: first line's y, line height and size; engine tags under them. */
  readonly colHead: { readonly y: number; readonly line: number; readonly size: number };
  readonly engineTag: { readonly y: number; readonly size: number };
  /** The servers the table was observed on, in the top-left corner. */
  readonly observed: {
    readonly x: number;
    readonly y: number;
    readonly line: number;
    readonly size: number;
  };
  readonly legend: { readonly x: number; readonly y: number; readonly size: number };
  /** Half the gaps between pairs, where the ANSI outline runs. */
  readonly inset: { readonly x: number; readonly y: number };
}

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly lane: {
    readonly x: number;
    readonly w: number;
    readonly chip: number;
    readonly font: number;
  };
  readonly laneY: Record<Session, number>;
  /** Centre x of step `n` (1 to 8; fractional inside a wait). */
  readonly stepX: (n: number) => number;
  readonly badgeR: number;
  /** Verbs over T1's badges and under T2's; the narrow stage leaves them out. */
  readonly verbs: { readonly size: number; readonly y: Record<Session, number> } | null;
  readonly noteY: Record<Session, number>;
  readonly noteSize: number;
  /** The statement just issued and the error, wrapped at `chars` per line. */
  readonly statement: {
    readonly at: Point;
    readonly size: number;
    readonly line: number;
    readonly chars: number;
  };
  /** The database the run was recorded on (wide only). */
  readonly server: Box | null;
  /** The outcome value; `room` is the widest it may get, centred on `at`. */
  readonly value: {
    readonly at: Point;
    readonly size: number;
    readonly caption: number;
    readonly room: number;
  };
  readonly matrix: MatrixLayout;
}

const DB_ORDER: Record<Database, number> = { postgresql: 0, mysql: 1 };

/** Splits a pair box into its two engine cells. */
function cellIn(pair: Box, db: Database, gap: number): Box {
  const w = (pair.w - gap) / 2;
  return { x: pair.x + DB_ORDER[db] * (w + gap), y: pair.y, w, h: pair.h };
}

export function wideLayout(): Layout {
  const laneY = { T1: 50, T2: 122 };
  const top = 238;
  const colX = 200;
  const colW = 97.5;
  const headH = 47;
  const rowH = 26;
  const pair = (level: IsolationLevel, anomaly: Anomaly): Box => ({
    x: colX + ANOMALIES.findIndex((item) => item.id === anomaly) * colW + 3,
    y: top + headH + ISOLATION_LEVELS.indexOf(level) * rowH,
    w: colW - 6,
    h: rowH - 4,
  });
  const matrixBottom = top + headH + ISOLATION_LEVELS.length * rowH;
  return {
    width: 1000,
    height: matrixBottom + 30,
    lane: { x: 20, w: 620, chip: 44, font: 14 },
    laneY,
    stepX: (n) => 112 + (n - 1) * 72,
    badgeR: 14,
    verbs: { size: 13, y: { T1: laneY.T1 - 31, T2: laneY.T2 + 31 } },
    noteY: { T1: laneY.T1 + 28, T2: laneY.T2 - 28 },
    noteSize: 11.5,
    statement: { at: [20, 176], size: 12, line: 16.5, chars: 84 },
    server: { x: 690, y: 10, w: 290, h: 46 },
    value: { at: [835, 128], size: 28, caption: 13, room: 300 },
    matrix: {
      levelsDown: true,
      pair,
      cell: (level, anomaly, db) => cellIn(pair(level, anomaly), db, 3),
      cellFont: 11,
      rowHead: { x: 20, size: 11.5 },
      colHead: { y: top + 9, line: 15, size: 11 },
      engineTag: { y: top + 37.5, size: 9 },
      observed: { x: 20, y: top + 9, line: 13, size: 9.5 },
      legend: { x: colX + 3, y: matrixBottom + 14, size: 11 },
      inset: { x: 3, y: 2 },
    },
  };
}

export function narrowLayout(): Layout {
  const laneY = { T1: 36, T2: 98 };
  const statementY = 148;
  const valueY = 246;
  const top = 306;
  const colX = 122;
  const colW = (392 - colX) / ISOLATION_LEVELS.length;
  const headH = 40;
  const rowH = 25;
  const pair = (level: IsolationLevel, anomaly: Anomaly): Box => ({
    x: colX + ISOLATION_LEVELS.indexOf(level) * colW + 2,
    y: top + headH + ANOMALIES.findIndex((item) => item.id === anomaly) * rowH,
    w: colW - 4,
    h: rowH - 4,
  });
  const matrixBottom = top + headH + ANOMALIES.length * rowH;
  return {
    width: 400,
    height: matrixBottom + 28,
    lane: { x: 8, w: 384, chip: 34, font: 12 },
    laneY,
    stepX: (n) => 60 + (n - 1) * 44.5,
    badgeR: 12,
    verbs: null,
    noteY: { T1: laneY.T1 + 27, T2: laneY.T2 + 27 },
    noteSize: 10,
    statement: { at: [8, statementY], size: 10, line: 14.5, chars: 62 },
    server: null,
    value: { at: [200, valueY], size: 22, caption: 11.5, room: 380 },
    matrix: {
      levelsDown: false,
      pair,
      cell: (level, anomaly, db) => cellIn(pair(level, anomaly), db, 2),
      cellFont: 8.5,
      rowHead: { x: 8, size: 10 },
      colHead: { y: top + 7, line: 11.5, size: 8.5 },
      engineTag: { y: top + 31, size: 7.5 },
      observed: { x: 8, y: top + 7, line: 11, size: 8 },
      legend: { x: 8, y: matrixBottom + 12, size: 10 },
      inset: { x: 2, y: 2 },
    },
  };
}

/** Level names over the narrow table's columns, in two lines. */
export const LEVEL_LINES: Record<IsolationLevel, readonly string[]> = {
  "READ UNCOMMITTED": ["READ", "UNCOMMITTED"],
  "READ COMMITTED": ["READ", "COMMITTED"],
  "REPEATABLE READ": ["REPEATABLE", "READ"],
  SERIALIZABLE: ["SERIALIZABLE"],
};

/**
 * The outline of the cells the ANSI table allows, as segments along the gaps between pairs:
 * each pair's side that has no allowed neighbour. `inset` is how far the line sits outside a
 * pair, half the gap to the next one.
 */
export function outlineOf(
  matrix: MatrixLayout,
  allowed: (level: IsolationLevel, anomaly: Anomaly) => boolean,
  inset: { readonly x: number; readonly y: number },
): [Point, Point][] {
  const segments: [Point, Point][] = [];
  const levels = ISOLATION_LEVELS;
  const anomalies = ANOMALIES.map((item) => item.id);
  const at = (row: number, col: number): boolean => {
    // Rows and columns as drawn: levels down on the wide table, anomalies down on the narrow one.
    const level = matrix.levelsDown ? levels[row] : levels[col];
    const anomaly = matrix.levelsDown ? anomalies[col] : anomalies[row];
    return level !== undefined && anomaly !== undefined && allowed(level, anomaly);
  };
  const rows = matrix.levelsDown ? levels.length : anomalies.length;
  const cols = matrix.levelsDown ? anomalies.length : levels.length;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (!at(row, col)) continue;
      const level = (matrix.levelsDown ? levels[row] : levels[col]) as IsolationLevel;
      const anomaly = (matrix.levelsDown ? anomalies[col] : anomalies[row]) as Anomaly;
      const box = matrix.pair(level, anomaly);
      const x0 = box.x - inset.x;
      const x1 = box.x + box.w + inset.x;
      const y0 = box.y - inset.y;
      const y1 = box.y + box.h + inset.y;
      if (!at(row - 1, col))
        segments.push([
          [x0, y0],
          [x1, y0],
        ]);
      if (!at(row + 1, col))
        segments.push([
          [x0, y1],
          [x1, y1],
        ]);
      if (!at(row, col - 1))
        segments.push([
          [x0, y0],
          [x0, y1],
        ]);
      if (!at(row, col + 1))
        segments.push([
          [x1, y0],
          [x1, y1],
        ]);
    }
  }
  return segments;
}

/** Breaks `text` into lines of at most `chars`, at spaces; a break before WHERE comes first. */
export function wrapText(text: string, chars: number): string[] {
  if (text.length <= chars) return [text];
  const where = text.indexOf(" WHERE ");
  if (where > 0 && where <= chars && text.length - where - 1 <= chars) {
    return [text.slice(0, where), text.slice(where + 1)];
  }
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > chars && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
