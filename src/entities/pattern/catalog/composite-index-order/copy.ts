import type { Column, Scenario } from "@/entities/pattern/catalog/composite-index-order/simulation";
import type { Locale } from "@/shared/i18n/locale";

const WHERE: Record<Scenario, string> = {
  prefix: "WHERE customer_id = 2 AND status = 2",
  "range-first": "WHERE customer_id = 2 AND created_at >= 5 AND status = 2",
  "eq-first": "WHERE customer_id = 2 AND status = 2 AND created_at >= 5",
  order: "WHERE customer_id = 2 AND status = 2",
  "full-scan": "WHERE status = 2 AND created_at >= 5",
  "skip-scan": "WHERE status = 2 AND created_at >= 5",
};

const ORDER: Partial<Record<Scenario, string>> = {
  order: "ORDER BY created_at DESC LIMIT 2",
};

const indexLabel = (columns: readonly Column[]) => `INDEX (${columns.join(", ")})`;

/** Words on the composite index order scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "복합 인덱스 컬럼 순서 시뮬레이션",
    where: WHERE,
    order: ORDER,
    index: indexLabel,
    root: "루트",
    counters: (seeks: number, reads: number, matches: number) =>
      `찾기 ${seeks}  읽음 ${reads}  결과 ${matches}`,
    caption: {
      seek: (key: string) => `(${key}) 위치로 찾아 내려가기`,
      kept: (key: string) => `(${key}) 읽기, 조건에 맞음`,
      dropped: (key: string, column: string) => `(${key}) 읽기, ${column} 조건으로 거름`,
      sort: (rows: number) => `${rows}행 정렬`,
    },
    outcome: (seeks: number, reads: number, matches: number, isSorted: boolean) =>
      `찾기 ${seeks}번, 항목 ${reads}개 읽어 ${matches}개 결과${isSorted ? ", 정렬" : ""}`,
    run: {
      title: "MySQL 8.4 실행 기록",
      header: (version: string) =>
        `MySQL ${version}, 100만 행, INDEX (customer_id, status, created_at)`,
      legend: "막대: 읽은 인덱스 항목 / 진한 부분: 결과 행",
      rangeFirst: "같은 조건, INDEX (customer_id, created_at, status)",
      keyLen: (bytes: number) => `key_len ${bytes}`,
      outcome: "key_len이 같아도 읽은 항목은 다름",
    },
  },
  en: {
    title: "Composite index column order simulation",
    where: WHERE,
    order: ORDER,
    index: indexLabel,
    root: "root",
    counters: (seeks: number, reads: number, matches: number) =>
      `seeks ${seeks}  read ${reads}  rows ${matches}`,
    caption: {
      seek: (key: string) => `Descend to (${key})`,
      kept: (key: string) => `Read (${key}): matches`,
      dropped: (key: string, column: string) => `Read (${key}): filtered on ${column}`,
      sort: (rows: number) => `Sort ${rows} rows`,
    },
    outcome: (seeks: number, reads: number, matches: number, isSorted: boolean) =>
      `${seeks} ${seeks === 1 ? "seek" : "seeks"}, ${reads} entries read, ${matches} rows${isSorted ? ", sorted" : ""}`,
    run: {
      title: "MySQL 8.4 recorded run",
      header: (version: string) =>
        `MySQL ${version}, 1M rows, INDEX (customer_id, status, created_at)`,
      legend: "Bar: index entries read / dark part: rows returned",
      rangeFirst: "Same query, INDEX (customer_id, created_at, status)",
      keyLen: (bytes: number) => `key_len ${bytes}`,
      outcome: "Same key_len, different entries read",
    },
  },
} as const satisfies Record<Locale, unknown>;
