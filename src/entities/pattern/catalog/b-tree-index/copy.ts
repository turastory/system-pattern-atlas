import type { Query } from "@/entities/pattern/catalog/b-tree-index/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** The stage's queries as SQL clauses: one line each on narrow stages. Same in both languages. */
export const SQL: Record<Query, readonly string[]> = {
  customer: ["SELECT * FROM orders", "WHERE customer_id = 3"],
  "customer-range": ["SELECT * FROM orders", "WHERE customer_id = 3 AND created_at >= 9"],
  "customer-latest": [
    "SELECT * FROM orders",
    "WHERE customer_id = 3",
    "ORDER BY created_at DESC LIMIT 2",
  ],
  "customer-covering": ["SELECT customer_id, created_at FROM orders", "WHERE customer_id = 3"],
  "created-only": ["SELECT * FROM orders", "WHERE created_at >= 9 AND created_at < 13"],
  "no-index": ["SELECT * FROM orders", "WHERE customer_id = 3"],
};

/** Words on the B-tree index stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "B-트리 인덱스 시뮬레이션",
    noIndex: "인덱스 없음",
    heap: "orders (heap)",
    primaryInsert: "PRIMARY (id)",
    segments: {
      index: "인덱스",
      primary: "PRIMARY",
      lookup: (id: number) => `id=${id}`,
    },
    levels: { root: "루트", inner: "내부", leaf: "잎", heap: (page: number) => `힙 ${page}` },
    pages: "읽은 페이지",
    pagesSub: {
      postgresql: (index: number, table: number) => `인덱스 ${index}, 힙 ${table}`,
      mysql: (index: number, table: number) => `인덱스 ${index}, PRIMARY ${table}`,
    },
    rows: "검사한 행",
    rowsSub: (returned: number) => `${returned}행 반환`,
    notes: {
      leftmost: "앞 컬럼 조건 없음",
      noIndex: "인덱스 없음",
      ordered: "정렬 단계 없음",
      covering: "테이블 읽지 않음",
      lookups: "행마다 PRIMARY 다시 찾기",
    },
    thumb: { pages: "페이지" },
  },
  en: {
    title: "B-tree index simulation",
    noIndex: "no index",
    heap: "orders (heap)",
    primaryInsert: "PRIMARY (id)",
    segments: {
      index: "index",
      primary: "PRIMARY",
      lookup: (id: number) => `id=${id}`,
    },
    levels: { root: "root", inner: "inner", leaf: "leaf", heap: (page: number) => `heap ${page}` },
    pages: "Pages read",
    pagesSub: {
      postgresql: (index: number, table: number) => `index ${index}, heap ${table}`,
      mysql: (index: number, table: number) => `index ${index}, PRIMARY ${table}`,
    },
    rows: "Rows examined",
    rowsSub: (returned: number) => `${returned} returned`,
    notes: {
      leftmost: "no leading-column condition",
      noIndex: "no index",
      ordered: "no sort step",
      covering: "table not read",
      lookups: "PRIMARY searched again per row",
    },
    thumb: { pages: "pages" },
  },
} as const satisfies Record<Locale, unknown>;
