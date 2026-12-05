import {
  DEFAULT_PARAMS,
  type SimulationParams,
} from "@/entities/pattern/catalog/b-tree-index/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/b-tree-index.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 simulation.ts의 모델이고, 실제 실행 수치는 research/verify/b-tree-index/results.tsv입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed query the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  noIndex: { ...DEFAULT_PARAMS, query: "no-index" },
  customer: { ...DEFAULT_PARAMS, query: "customer" },
  innodb: { ...DEFAULT_PARAMS, db: "mysql", query: "customer" },
  range: { ...DEFAULT_PARAMS, query: "customer-range" },
  createdOnly: { ...DEFAULT_PARAMS, query: "created-only" },
  latest: { ...DEFAULT_PARAMS, query: "customer-latest" },
  covering: { ...DEFAULT_PARAMS, query: "customer-covering" },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "순차 스캔",
        gloss:
          "인덱스 없이 테이블의 모든 페이지를 차례로 읽고, 조건에 맞지 않는 행을 버리는 방식입니다.",
      },
      {
        term: "B-tree",
        gloss:
          "키를 정렬해 둔 다단계 트리입니다. 루트에서 잎까지 내려가 키를 찾고, 정렬된 순서로 읽을 수 있습니다.",
      },
      {
        term: "클러스터드 인덱스",
        gloss:
          "InnoDB에서 행을 잎에 담는 기본 키 B-tree입니다. 보조 인덱스는 기본 키를 담고, 그 값으로 클러스터드 인덱스를 다시 찾습니다.",
        slug: "clustered-index",
      },
      {
        term: "복합 인덱스",
        gloss: "여러 컬럼을 키로 쓰는 인덱스입니다. 앞 컬럼부터 정렬돼 있습니다.",
        slug: "composite-index-order",
      },
      {
        term: "skip scan",
        gloss:
          "앞 컬럼 조건이 없을 때 앞 컬럼의 값마다 범위 스캔을 하는 방식입니다. MySQL 8.0.13과 PostgreSQL 18부터 있습니다.",
      },
      {
        term: "커버링 인덱스",
        gloss: "쿼리에 필요한 컬럼을 모두 담아, 테이블을 읽지 않고 답할 수 있는 인덱스입니다.",
        slug: "covering-index",
      },
    ],
    chapters: [
      {
        keyword: "순차 스캔",
        title: "인덱스 없이 찾기",
        scene: SCENES.noIndex,
        body: [
          "주문 테이블에서 한 고객의 주문을 찾습니다. 인덱스가 없으면 DB는 테이블의 모든 페이지를 읽고 조건에 맞지 않는 행을 버립니다.",
          "이 시뮬레이션에서는 주문 24행이 힙 6쪽에 있고, 고객 3의 주문 4행을 찾으려고 6쪽을 모두 읽어 24행을 검사합니다. 실행 결과 100만 행 테이블에서 customer_id = 4242를 찾자 PostgreSQL 17.12는 **순차 스캔**으로 13,334쪽을 모두 읽고 999,900행을 버렸고, MySQL 8.4.13 InnoDB는 100만 행을 모두 읽었습니다.",
        ],
        note: {
          kind: "limit",
          text: "찾는 행이 몇 개뿐이어도 테이블 전체를 읽습니다. 그렇다면 키를 정렬해 두고 필요한 곳만 찾아가면 어떨까요?",
        },
      },
      {
        keyword: "B-tree",
        title: "정렬된 트리를 따라 내려가기",
        scene: SCENES.customer,
        body: [
          "Bayer와 McCreight가 1972년 외부 저장 장치의 인덱스로 제안한 **B-tree**를 씁니다. 변형인 __B+-tree__는 모든 키를 정렬해 잎에 두고, 위 단계에는 다음 단계를 찾을 키만 두며, 잎을 왼쪽에서 오른쪽으로 잇습니다. 루트에서 잎까지 내려가 첫 키를 찾고, 다음 키는 이어진 잎에서 읽습니다. PostgreSQL btree도 잎이 테이블 행을 가리키는 이 구조입니다.",
          "이 시뮬레이션에서 (customer_id, created_at) 인덱스는 페이지당 키 4개로 3단계입니다. 고객 3을 찾으려고 루트, 내부 페이지, 잎 2쪽을 읽고, 잎이 가리키는 힙 4쪽을 읽어 8쪽으로 답합니다. 실행 결과 100만 행의 PostgreSQL 기본 키 인덱스도 3단계였고, 고객 하나의 주문은 인덱스 4쪽과 힙 100쪽으로 찾았습니다.",
        ],
        note: {
          kind: "cost",
          text: "한 고객의 행이 테이블 곳곳에 흩어져 있으면 행마다 다른 힙 페이지를 읽습니다. 실행 결과 한 고객의 100행은 힙 100쪽을 읽었고, 연속된 id 100개는 인덱스와 힙을 합쳐 8쪽이었습니다. 그렇다면 행을 기본 키 B-tree의 잎에 두는 InnoDB는 어떻게 찾을까요?",
        },
      },
      {
        keyword: "클러스터드 인덱스",
        title: "기본 키로 한 번 더 찾는 InnoDB",
        scene: SCENES.innodb,
        body: [
          "InnoDB 테이블은 기본 키 B-tree인 **클러스터드 인덱스** 자체이고, 행이 그 잎에 있습니다. 보조 인덱스 항목은 힙 위치 대신 기본 키를 담고, 찾은 행은 그 기본 키로 클러스터드 인덱스에서 다시 찾습니다.",
          "이 시뮬레이션에서 같은 조회는 보조 인덱스 4쪽을 읽은 뒤, 행 4개마다 PRIMARY를 루트부터 3쪽씩 읽어 모두 16쪽을 읽습니다.",
        ],
        note: {
          kind: "cost",
          text: "기본 키가 길면 보조 인덱스도 커집니다. Uber는 보조 인덱스로 찾을 때 InnoDB가 인덱스 두 개를 찾으므로 PostgreSQL보다 조금 불리하다고 적었습니다. 그렇다면 고객 조건에 날짜 범위를 더하면 인덱스는 어디까지 좁힐까요?",
        },
      },
      {
        keyword: "복합 인덱스",
        title: "앞 컬럼으로 구간 좁히기",
        scene: SCENES.range,
        body: [
          "**복합 인덱스**는 앞 컬럼부터 정렬돼 있어, 앞 컬럼의 등호와 그다음 컬럼의 범위로 읽을 구간을 좁힙니다.",
          "이 시뮬레이션에서 customer_id = 3 AND created_at >= 9는 인덱스 3쪽과 힙 2쪽, 모두 5쪽으로 답합니다. 실행 결과 100만 행에서 같은 모양의 조건은 PostgreSQL 17.12에서 인덱스 3쪽으로 57행을 찾았습니다.",
        ],
        note: {
          kind: "limit",
          text: "앞 컬럼 조건이 없으면 B-tree는 읽을 구간을 정하지 못합니다. 그렇다면 created_at 범위만 주면 어떻게 될까요?",
        },
      },
      {
        keyword: "skip scan",
        title: "앞 컬럼을 건너뛰어 전체 읽기",
        scene: SCENES.createdOnly,
        body: [
          "이 시뮬레이션에서 created_at >= 9 AND created_at < 13은 (customer_id, created_at) 인덱스를 쓰지 못해 힙 6쪽을 모두 읽고 24행을 검사합니다. 실행 결과 created_at 범위만 준 SELECT *는 PostgreSQL 17.12가 순차 스캔으로 13,334쪽을, MySQL 8.4.13 InnoDB가 테이블 스캔으로 100만 행을 읽었습니다.",
          "MySQL 8.0.13부터는 쿼리가 인덱스 컬럼만 참조하는 등 조건을 만족하면 **skip scan**으로 첫 컬럼의 값마다 범위 스캔을 합니다. PostgreSQL은 18에서 btree skip scan을 더했습니다.",
        ],
        note: {
          kind: "cost",
          text: "이런 조건이 잦아 그 컬럼을 앞에 둔 인덱스를 따로 만들면, 행을 넣을 때마다 그 인덱스에도 항목을 넣어야 합니다. 실행 결과 200,000행을 넣을 때 보조 인덱스 3개를 더하자 PostgreSQL WAL은 40.5MB에서 87.0MB로, InnoDB redo는 26.7MB에서 46.4MB로 늘었습니다. 지금까지는 인덱스로 행을 찾았습니다. 정렬에도 인덱스를 쓸 수 있을까요?",
        },
      },
      {
        keyword: "B-tree",
        title: "정렬된 순서로 앞의 몇 행만 읽기",
        scene: SCENES.latest,
        body: [
          "PostgreSQL 인덱스 중 정렬된 출력을 내는 것은 B-tree뿐입니다. ORDER BY와 맞는 인덱스가 있으면 뒤에서부터 읽어 DESC를 내고, LIMIT n의 첫 n행을 나머지를 읽지 않고 돌려줍니다.",
          "이 시뮬레이션에서 고객 3의 최근 주문 2건은 인덱스 3쪽과 힙 2쪽으로, 정렬 단계 없이 나옵니다. 실행 결과 한 고객의 최근 주문 10건은 PostgreSQL 17.12에서 Index Scan Backward로 13쪽을 읽었고, MySQL 8.4.13 InnoDB는 인덱스를 거꾸로 읽었습니다.",
        ],
        note: {
          kind: "limit",
          text: "인덱스가 없는 amount로 정렬하자 두 DB 모두 테이블 전체를 읽고 정렬했습니다. 인덱스로 찾아도 힙을 읽는 비용은 남습니다. 그렇다면 필요한 컬럼을 모두 인덱스에 담으면 어떨까요?",
        },
      },
      {
        keyword: "커버링 인덱스",
        title: "테이블을 읽지 않는 커버링 인덱스",
        scene: SCENES.covering,
        body: [
          "쿼리에 필요한 컬럼이 모두 인덱스에 있으면 테이블을 읽지 않습니다. 이런 인덱스가 **커버링 인덱스**입니다. PostgreSQL은 INCLUDE로 키가 아닌 컬럼을 인덱스에 더할 수 있습니다.",
          "이 시뮬레이션에서 SELECT customer_id, created_at은 인덱스 4쪽만 읽습니다. 실행 결과 PostgreSQL 17.12는 Index Only Scan(Heap Fetches: 0, 5쪽)으로, MySQL 8.4.13 InnoDB는 Covering index lookup으로 답했습니다.",
        ],
        note: {
          kind: "cost",
          text: "PostgreSQL Index Only Scan은 visibility map에서 all-visible로 표시된 페이지만 힙을 건너뛰므로, [VACUUM](mvcc)이 늦으면 일반 인덱스 스캔과 같아집니다. InnoDB는 보조 인덱스 레코드가 delete-mark됐거나 더 새 트랜잭션이 그 페이지를 고쳤으면 커버링을 쓰지 않고 클러스터드 인덱스를 읽습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Sequential scan",
        gloss:
          "Reading every page of the table in turn, without an index, and discarding the rows that don't match.",
      },
      {
        term: "B-tree",
        gloss:
          "A multi-level tree of sorted keys. A lookup walks from the root to a leaf, and the keys can be read in sorted order.",
      },
      {
        term: "Clustered index",
        gloss:
          "The InnoDB primary key B-tree that holds the rows in its leaves. Secondary indexes hold the primary key and look the row up again in it.",
        slug: "clustered-index",
      },
      {
        term: "Composite index",
        gloss: "An index keyed on several columns, sorted by the first column first.",
        slug: "composite-index-order",
      },
      {
        term: "Skip scan",
        gloss:
          "With no condition on the leading column, one range scan per value of that column. MySQL has it since 8.0.13, PostgreSQL since 18.",
      },
      {
        term: "Covering index",
        gloss:
          "An index that holds every column a query needs, so the query is answered without reading the table.",
        slug: "covering-index",
      },
    ],
    chapters: [
      {
        keyword: "Sequential scan",
        title: "Find without an index",
        scene: SCENES.noIndex,
        body: [
          "We look up one customer's orders in the orders table. Without an index, the database reads every page of the table and discards the rows that don't match.",
          "In this simulation 24 orders sit on 6 heap pages, and finding customer 3's 4 orders reads all 6 pages and examines 24 rows. In the recorded run, customer_id = 4242 on a 1,000,000-row table made PostgreSQL 17.12 read all 13,334 pages in a **sequential scan** and discard 999,900 rows, and MySQL 8.4.13 InnoDB read all 1,000,000 rows.",
        ],
        note: {
          kind: "limit",
          text: "Even when only a few rows match, the whole table is read. So what if the keys were kept sorted and a lookup went straight to the part it needs?",
        },
      },
      {
        keyword: "B-tree",
        title: "Walk down a sorted tree",
        scene: SCENES.customer,
        body: [
          "Use the **B-tree**, which Bayer and McCreight proposed in 1972 as an index for external storage. The __B+-tree__ variant keeps all keys sorted in the leaves, keeps only the keys that lead to the next level above them, and links the leaves left to right. A lookup walks from the root to a leaf to find the first key, and reads the next keys along the linked leaves. PostgreSQL btree has this structure, with leaf pages pointing to table rows.",
          "In this simulation the (customer_id, created_at) index has 4 keys per page and 3 levels. Finding customer 3 reads the root, an inner page and 2 leaves, then the 4 heap pages the leaves point to: 8 pages. In the recorded run the primary key index of a 1,000,000-row PostgreSQL table also had 3 levels, and one customer's orders took 4 index pages and 100 heap pages.",
        ],
        note: {
          kind: "cost",
          text: "When a customer's rows are spread over the table, each row costs its own heap page. In the recorded run one customer's 100 rows read 100 heap pages, while 100 consecutive ids read 8 pages, index and heap together. So how does InnoDB, which keeps the rows in the leaves of its primary key B-tree, find them?",
        },
      },
      {
        keyword: "Clustered index",
        title: "InnoDB looks up the primary key again",
        scene: SCENES.innodb,
        body: [
          "An InnoDB table is its primary key B-tree, the **clustered index**, with the rows in its leaves. A secondary index entry holds the primary key instead of a heap location, and each row it finds is looked up again by that key in the clustered index.",
          "In this simulation the same query reads 4 secondary index pages, then 3 PRIMARY pages from the root for each of the 4 rows: 16 pages in all.",
        ],
        note: {
          kind: "cost",
          text: "A long primary key makes the secondary indexes larger too. Uber wrote that a lookup through a secondary index searches two indexes on InnoDB, which puts it slightly behind PostgreSQL. So how far does the index narrow the search when a date range joins the customer condition?",
        },
      },
      {
        keyword: "Composite index",
        title: "Narrow the range with the leading column",
        scene: SCENES.range,
        body: [
          "A **composite index** is sorted by its first column first, so equality on the leading column plus a range on the next narrow the part to read.",
          "In this simulation customer_id = 3 AND created_at >= 9 takes 3 index pages and 2 heap pages, 5 in all. In the recorded run on 1,000,000 rows, the same kind of condition found 57 rows in 3 index pages on PostgreSQL 17.12.",
        ],
        note: {
          kind: "limit",
          text: "Without a condition on the leading column, a B-tree can't bound the part to read. So what happens with a created_at range alone?",
        },
      },
      {
        keyword: "Skip scan",
        title: "Skip the leading column and read everything",
        scene: SCENES.createdOnly,
        body: [
          "In this simulation created_at >= 9 AND created_at < 13 can't use the (customer_id, created_at) index, so it reads all 6 heap pages and examines 24 rows. In the recorded run a SELECT * on a created_at range alone made PostgreSQL 17.12 read 13,334 pages in a sequential scan and MySQL 8.4.13 InnoDB read 1,000,000 rows in a table scan.",
          "Since 8.0.13 MySQL can use a **skip scan**, one range scan per value of the first index column, when the query references only index columns and meets the other conditions. PostgreSQL added btree skip scans in 18.",
        ],
        note: {
          kind: "cost",
          text: "If such conditions are common and you add an index that leads with that column, every insert has to add an entry to that index too. In the recorded run, adding three secondary indexes took inserting 200,000 rows from 40.5 MB to 87.0 MB of WAL on PostgreSQL and from 26.7 MB to 46.4 MB of redo on InnoDB. So far the index has found rows. Can it serve a sort too?",
        },
      },
      {
        keyword: "B-tree",
        title: "Read the first few rows in sorted order",
        scene: SCENES.latest,
        body: [
          "Among PostgreSQL index types only B-tree produces sorted output. With an index matching the ORDER BY, it reads backward to produce DESC and returns the first n rows of LIMIT n without scanning the rest.",
          "In this simulation customer 3's latest 2 orders take 3 index pages and 2 heap pages and come out with no sort step. In the recorded run a customer's latest 10 orders took an Index Scan Backward over 13 pages on PostgreSQL 17.12, and MySQL 8.4.13 InnoDB read the index in reverse.",
        ],
        note: {
          kind: "limit",
          text: "Sorting by amount, which had no index, made both databases read and sort the whole table. Even with an index, reading the heap still costs pages. So what if the index held every column the query needs?",
        },
      },
      {
        keyword: "Covering index",
        title: "A covering index skips the table",
        scene: SCENES.covering,
        body: [
          "When every column the query needs is in the index, the table isn't read. Such an index is a **covering index**. PostgreSQL can add non-key columns to an index with INCLUDE.",
          "In this simulation SELECT customer_id, created_at reads only 4 index pages. In the recorded run PostgreSQL 17.12 answered with an Index Only Scan (Heap Fetches: 0, 5 pages) and MySQL 8.4.13 InnoDB with a Covering index lookup.",
        ],
        note: {
          kind: "cost",
          text: "A PostgreSQL Index Only Scan skips the heap only for pages marked all-visible in the visibility map, so with [VACUUM](mvcc) behind it does no better than a plain index scan. InnoDB doesn't use the covering index when the secondary index record is delete-marked or a newer transaction changed its page, and reads the clustered index instead.",
        },
      },
    ],
  },
};
