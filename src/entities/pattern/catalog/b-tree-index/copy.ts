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

/** Control labels for the queries, in mono. */
const QUERY_OPTIONS: Record<Query, string> = {
  customer: "customer_id = 3",
  "customer-range": "+ created_at >= 9",
  "customer-latest": "ORDER BY created_at DESC LIMIT 2",
  "customer-covering": "SELECT customer_id, created_at",
  "created-only": "created_at >= 9 AND < 13",
  "no-index": "customer_id = 3",
};

/** Labels of the recorded queries (on 1,000,000 rows, so the constants differ). */
const OBSERVED_QUERIES: Record<Query, string> = {
  customer: "customer_id = ?",
  "customer-range": "customer_id = ? AND created_at >= ?",
  "customer-latest": "customer_id = ? ORDER BY created_at DESC LIMIT 10",
  "customer-covering": "SELECT customer_id, created_at",
  "created-only": "created_at >= ? AND created_at < ?",
  "no-index": "customer_id = ?",
};

export const INDEX_NAME = "orders_customer_created";

/** Words on the B-tree index stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "B-트리 인덱스 시뮬레이션",
    model: (rows: number, perPage: number) =>
      `이 시뮬레이션에서  주문 ${rows}행, 페이지당 키 ${perPage}개`,
    insertModel: (keys: number, perPage: number) =>
      `이 시뮬레이션에서  키 ${keys}개, 페이지당 키 ${perPage}개`,
    index: `${INDEX_NAME} (customer_id, created_at)`,
    noIndex: "인덱스 없음",
    heap: "orders (heap)",
    primary: "orders (PRIMARY, 클러스터드 인덱스)",
    primaryInsert: "PRIMARY (id)",
    heapPage: (page: number) => `페이지 ${page}`,
    segments: {
      index: "인덱스",
      table: "힙",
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
    insertSql: "INSERT INTO orders",
    insertKeys: { sequential: "id 순서대로", random: "id 무작위 순서" },
    leaves: "잎 페이지",
    leavesSub: (fill: number) => `채움 ${fill}%`,
    splits: (splits: number) => `분할 ${splits}번`,
    height: (height: number) => `높이 ${height}`,
    status: {
      select: (read: number, total: number) => `읽기 ${read}/${total}`,
      insert: (done: number, total: number) => `삽입 ${done}/${total}`,
    },
    databaseTitle: "데이터베이스",
    database: "제품",
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    operationTitle: "작업",
    operation: "문장",
    queryTitle: "조회",
    query: "조건",
    queryTip:
      "인덱스는 customer_id로 먼저, 같은 customer_id 안에서 created_at으로 정렬됩니다. 앞 컬럼 조건이 있어야 읽을 구간을 좁힙니다.",
    queries: { ...QUERY_OPTIONS, "no-index": "customer_id = 3, 인덱스 없음" },
    insertTitle: "삽입",
    order: "키 순서",
    orderTip:
      "가장 큰 키를 넣어 오른쪽 끝 잎이 나뉘면 PostgreSQL은 fillfactor(기본 90)만큼 남깁니다. 이 시뮬레이션에서는 키 4개 중 3개입니다. 그 밖의 분할은 반으로 나눕니다.",
    orders: { sequential: "순차", random: "무작위" },
    observed: (engine: string) => `${engine}에서 관찰`,
    observedScale: {
      postgresql: (rows: string, perCustomer: number) =>
        `Buffers (페이지), ${rows}행, 고객당 ${perCustomer}행`,
      mysql: (rows: string, perCustomer: number) =>
        `Handler_read_next + _prev + _rnd_next, ${rows}행, 고객당 ${perCustomer}행`,
      leaves: (rows: string) => `${rows}행 기본 키의 잎 페이지`,
    },
    observedQueries: { ...OBSERVED_QUERIES, "no-index": "customer_id = ?, 인덱스 없음" },
    observedOrders: { sequential: "id 순서대로", random: "id 무작위 순서" },
    density: (percent: string) => `밀도 ${percent}%`,
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "관찰 값은 실제 서버의 orders 1,000,000행(고객 10,000명)에서 실행한 결과입니다. PostgreSQL은 EXPLAIN ANALYZE의 Buffers, MySQL은 Handler_read_* 상태 변수입니다. 시뮬레이션은 페이지 용량을 키 개수로 세는 모델이고, 실제 8 kB(PostgreSQL)나 16 kB(InnoDB) 페이지에는 키가 수백 개 들어갑니다.",
    related: "관련 항목",
    links: { "gap-lock": "갭 잠금" },
    thumb: { pages: "페이지" },
  },
  en: {
    title: "B-tree index simulation",
    model: (rows: number, perPage: number) =>
      `In this simulation  ${rows} orders, ${perPage} keys per page`,
    insertModel: (keys: number, perPage: number) =>
      `In this simulation  ${keys} keys, ${perPage} keys per page`,
    index: `${INDEX_NAME} (customer_id, created_at)`,
    noIndex: "no index",
    heap: "orders (heap)",
    primary: "orders (PRIMARY, clustered index)",
    primaryInsert: "PRIMARY (id)",
    heapPage: (page: number) => `page ${page}`,
    segments: {
      index: "index",
      table: "heap",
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
    insertSql: "INSERT INTO orders",
    insertKeys: { sequential: "ids in order", random: "ids in random order" },
    leaves: "Leaf pages",
    leavesSub: (fill: number) => `${fill}% full`,
    splits: (splits: number) => `${splits} ${splits === 1 ? "split" : "splits"}`,
    height: (height: number) => `height ${height}`,
    status: {
      select: (read: number, total: number) => `read ${read}/${total}`,
      insert: (done: number, total: number) => `insert ${done}/${total}`,
    },
    databaseTitle: "Database",
    database: "Product",
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    operationTitle: "Operation",
    operation: "Statement",
    queryTitle: "Query",
    query: "Condition",
    queryTip:
      "The index sorts by customer_id first, then by created_at within each customer_id. Only a condition on the leading column narrows the part to read.",
    queries: { ...QUERY_OPTIONS, "no-index": "customer_id = 3, no index" },
    insertTitle: "Insert",
    order: "Key order",
    orderTip:
      "When a new largest key splits the rightmost leaf, PostgreSQL leaves it fillfactor (default 90) percent full. In this simulation that is 3 of 4 keys. Other splits halve the page.",
    orders: { sequential: "sequential", random: "random" },
    observed: (engine: string) => `observed on ${engine}`,
    observedScale: {
      postgresql: (rows: string, perCustomer: number) =>
        `Buffers (pages), ${rows} rows, ${perCustomer} per customer`,
      mysql: (rows: string, perCustomer: number) =>
        `Handler_read_next + _prev + _rnd_next, ${rows} rows, ${perCustomer} per customer`,
      leaves: (rows: string) => `leaf pages of a ${rows}-row primary key`,
    },
    observedQueries: { ...OBSERVED_QUERIES, "no-index": "customer_id = ?, no index" },
    observedOrders: { sequential: "ids in order", random: "ids in random order" },
    density: (percent: string) => `density ${percent}%`,
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip:
      "Observed values come from runs on a real server with 1,000,000 orders (10,000 customers). PostgreSQL values are Buffers from EXPLAIN ANALYZE, MySQL values are Handler_read_* status variables. The simulation counts page capacity in keys, a model choice; a real 8 kB (PostgreSQL) or 16 kB (InnoDB) page holds hundreds of keys.",
    related: "Related",
    links: { "gap-lock": "Gap lock" },
    thumb: { pages: "pages" },
  },
} as const satisfies Record<Locale, unknown>;
