import type { Locale } from "@/shared/i18n/locale";

const ROWS = ["a", "b", "c", "d", "e", "f"];

/** Row name on the stage: a, b, c, ... */
export const rowName = (row: number) => ROWS[row] ?? String(row);

/** Words on the MVCC stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "MVCC 시뮬레이션",
    model: (rows: number, perPage: number) =>
      `이 시뮬레이션에서  행 ${rows}개, 페이지당 튜플 ${perPage}개`,
    hll: "History list length",
    dead: (dead: number, held: number) =>
      held > 0 ? `dead tuple ${dead}개, 지울 수 없음 ${held}개` : `dead tuple ${dead}개`,
    undoCount: (records: number, held: number) =>
      held > 0 ? `undo 레코드 ${records}개, 지울 수 없음 ${held}개` : `undo 레코드 ${records}개`,
    purgeRun: (tick: number, removed: number) => `purge (틱 ${tick}): 레코드 ${removed}개 삭제`,
    longRead: (row: string, value: string, versions: number) =>
      `L  ${row} = ${value}  버전 ${versions}개 읽음`,
    freshRead: (row: string, value: string, versions: number) =>
      `새 트랜잭션  ${row} = ${value}  버전 ${versions}개 읽음`,
    vacuumNote: (removed: number, held: number) =>
      held > 0
        ? `VACUUM: ${removed} removed, ${held} are dead but not yet removable`
        : `VACUUM: ${removed} removed`,
    thumb: { pages: "페이지" },
    story: {
      begin: "L  BEGIN ISOLATION LEVEL REPEATABLE READ, SELECT a",
      update: (tick: number) => `W  틱 ${tick}: 모든 행 UPDATE, COMMIT`,
      commit: "L  COMMIT",
    },
  },
  en: {
    title: "MVCC simulation",
    model: (rows: number, perPage: number) =>
      `In this simulation  ${rows} rows, ${perPage} tuples per page`,
    hll: "History list length",
    dead: (dead: number, held: number) =>
      held > 0 ? `${dead} dead tuples, ${held} not removable` : `${dead} dead tuples`,
    undoCount: (records: number, held: number) =>
      held > 0 ? `${records} undo records, ${held} not removable` : `${records} undo records`,
    purgeRun: (tick: number, removed: number) =>
      `purge (tick ${tick}): ${removed} records discarded`,
    longRead: (row: string, value: string, versions: number) =>
      `L  ${row} = ${value}  ${versions} ${versions === 1 ? "version" : "versions"} read`,
    freshRead: (row: string, value: string, versions: number) =>
      `new transaction  ${row} = ${value}  ${versions} ${versions === 1 ? "version" : "versions"} read`,
    vacuumNote: (removed: number, held: number) =>
      held > 0
        ? `VACUUM: ${removed} removed, ${held} are dead but not yet removable`
        : `VACUUM: ${removed} removed`,
    thumb: { pages: "pages" },
    story: {
      begin: "L  BEGIN ISOLATION LEVEL REPEATABLE READ, SELECT a",
      update: (tick: number) => `W  tick ${tick}: UPDATE every row, COMMIT`,
      commit: "L  COMMIT",
    },
  },
} as const satisfies Record<Locale, unknown>;
