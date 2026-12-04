import type { PageRead, Scenario } from "@/entities/pattern/catalog/covering-index/simulation";
import type { Locale } from "@/shared/i18n/locale";

const list = (ids: readonly number[]) => ids.join(", ");

/** Words on the covering index scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "커버링 인덱스 시뮬레이션",
    query: {
      "index-scan": "SELECT customer_id, amount WHERE customer_id = 'B'",
      covering: "SELECT customer_id, amount WHERE customer_id = 'B'",
      "by-payload": "SELECT customer_id, amount WHERE amount = 70",
      "vm-empty": "SELECT customer_id, amount WHERE customer_id = 'B'",
      "vm-one-changed": "SELECT customer_id, amount WHERE customer_id = 'B'",
    } satisfies Record<Scenario, string>,
    index: (hasPayload: boolean) =>
      hasPayload ? "(customer_id) INCLUDE (amount)" : "(customer_id)",
    root: "루트",
    heap: "힙 페이지",
    vm: "VM",
    caption: (read: PageRead, indexOnly: boolean): string => {
      if (read.structure === "root") return "인덱스 루트 읽기";
      if (read.structure === "leaf")
        return read.ids.length > 0
          ? `잎 ${read.page}에서 B의 id ${list(read.ids)} 찾기`
          : `잎 ${read.page}을 읽고 amount로 거르기`;
      return indexOnly
        ? `힙 ${read.page}쪽이 all-visible이 아니라 id ${list(read.ids)} 확인`
        : `힙 ${read.page}쪽에서 id ${list(read.ids)}의 amount 읽기`;
    },
    outcome: (reads: number, heapFetches: number | null) =>
      `페이지 읽기 ${reads}번${heapFetches === null ? "" : `, Heap Fetches ${heapFetches}`}`,
    run: {
      title: "PostgreSQL 17과 MySQL 8.4 실행 기록",
      pgHeader: (version: string) => `PostgreSQL ${version}, 고객 1명의 100행, Heap Fetches`,
      stages: ["VACUUM 전 (강제)", "VACUUM 뒤", "UPDATE 200행 뒤", "다시 VACUUM"],
      myHeader: (version: string) => `MySQL ${version}, 같은 조회의 버퍼 풀 페이지 요청`,
      keyOnly: "(customer_id)",
      composite: "(customer_id, amount)",
      outcome: "커버링이어도 PostgreSQL은 VACUUM이 따라가야 힙을 건너뜀",
    },
  },
  en: {
    title: "Covering index simulation",
    query: {
      "index-scan": "SELECT customer_id, amount WHERE customer_id = 'B'",
      covering: "SELECT customer_id, amount WHERE customer_id = 'B'",
      "by-payload": "SELECT customer_id, amount WHERE amount = 70",
      "vm-empty": "SELECT customer_id, amount WHERE customer_id = 'B'",
      "vm-one-changed": "SELECT customer_id, amount WHERE customer_id = 'B'",
    } satisfies Record<Scenario, string>,
    index: (hasPayload: boolean) =>
      hasPayload ? "(customer_id) INCLUDE (amount)" : "(customer_id)",
    root: "root",
    heap: "Heap pages",
    vm: "VM",
    caption: (read: PageRead, indexOnly: boolean): string => {
      if (read.structure === "root") return "Read the index root";
      if (read.structure === "leaf")
        return read.ids.length > 0
          ? `Find B's ids ${list(read.ids)} in leaf ${read.page}`
          : `Read leaf ${read.page}, filter on amount`;
      return indexOnly
        ? `Heap page ${read.page} isn't all-visible: check id ${list(read.ids)}`
        : `Read id ${list(read.ids)}'s amount from heap page ${read.page}`;
    },
    outcome: (reads: number, heapFetches: number | null) =>
      `${reads} page reads${heapFetches === null ? "" : `, Heap Fetches ${heapFetches}`}`,
    run: {
      title: "PostgreSQL 17 and MySQL 8.4 runs",
      pgHeader: (version: string) => `PostgreSQL ${version}, one customer's 100 rows, Heap Fetches`,
      stages: ["before VACUUM (forced)", "after VACUUM", "after 200 updates", "VACUUM again"],
      myHeader: (version: string) => `MySQL ${version}, buffer pool page requests, same query`,
      keyOnly: "(customer_id)",
      composite: "(customer_id, amount)",
      outcome: "Covered, yet PostgreSQL skips the heap only after VACUUM",
    },
  },
} as const satisfies Record<Locale, unknown>;
