import type { Scenario } from "@/entities/pattern/catalog/covering-index/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/covering-index.tsv (guide.ts와 같은 주장만 씁니다)
// "run" 장면은 research/verify/covering-index에서 postgres:17.12와 mysql:8.4.13으로 기록한 실행이고,
// 나머지는 모델입니다.

/** A model scenario, or the recorded runs. */
export type StoryScene = Scenario | "run";

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: StoryScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "인덱스 스캔",
        gloss: "인덱스에서 맞는 항목을 찾은 뒤, 나머지 컬럼은 테이블의 행에서 읽는 방식입니다.",
      },
      {
        term: "커버링 인덱스",
        gloss: "쿼리가 읽는 컬럼을 모두 담아, 테이블을 읽지 않고 답할 수 있는 인덱스입니다.",
      },
      {
        term: "Index Only Scan",
        gloss: "PostgreSQL에서 인덱스만 읽고 힙을 건너뛰는 실행 계획 노드입니다.",
      },
      {
        term: "INCLUDE",
        gloss:
          "검색 키가 아닌 컬럼을 인덱스 잎에 담는 CREATE INDEX 절입니다. PostgreSQL 11부터 있습니다.",
      },
      {
        term: "visibility map",
        gloss:
          "PostgreSQL이 힙 페이지마다 모든 행이 모든 트랜잭션에 보이는지(all-visible)를 비트로 기록한 구조입니다.",
      },
      {
        term: "VACUUM",
        gloss: "PostgreSQL에서 visibility map 비트를 켜는 유일한 작업입니다.",
      },
      {
        term: "Heap Fetches",
        gloss:
          "Index Only Scan이 all-visible이 아닌 페이지 때문에 힙을 읽은 횟수로, EXPLAIN ANALYZE가 보여 줍니다.",
      },
    ],
    chapters: [
      {
        keyword: "인덱스 스캔",
        title: "인덱스로 찾고 힙에서 컬럼 읽기",
        scene: "index-scan",
        body: [
          "고객 B의 주문에서 customer_id와 amount를 읽습니다. customer_id에만 인덱스가 있으면 DB는 인덱스에서 맞는 항목을 찾고, amount는 행이 있는 힙 페이지에서 읽습니다. 이 방식이 **인덱스 스캔**입니다.",
          "마지막 장면을 빼면 장면은 실제 DB가 아니라 시뮬레이션 모델이고, 페이지 하나에 항목 4개가 들어갑니다. 이 시뮬레이션에서는 루트와 잎을 읽은 뒤 행 4개마다 힙을 읽어 모두 6번 읽습니다. 실행 기록(PostgreSQL 17.12)에서 행 20만 개 중 고객 1명의 100행을 읽자 Bitmap Heap Scan이 힙 블록 100개를 읽었습니다.",
        ],
        note: {
          kind: "limit",
          text: "찾은 행마다 힙 페이지를 하나씩 더 읽습니다. 그렇다면 amount도 인덱스에 담으면 어떨까요?",
        },
      },
      {
        keyword: "커버링 인덱스",
        title: "읽을 컬럼을 인덱스에 모두 담기",
        scene: "covering",
        body: [
          "쿼리가 읽는 컬럼이 모두 인덱스에 있으면 테이블을 읽지 않고 답할 수 있습니다. 자주 실행하는 쿼리에 필요한 컬럼을 담도록 만든 인덱스가 **커버링 인덱스**입니다. PostgreSQL은 이렇게 실행하는 계획을 **Index Only Scan**이라 부르고, [B-tree 인덱스](b-tree-index)는 늘 이를 지원합니다. GIN 인덱스는 항목에 원래 값의 일부만 담아 지원하지 않습니다.",
          "MySQL은 인덱스 트리만으로 컬럼을 읽으면 EXPLAIN의 Extra에 __Using index__를 표시합니다. InnoDB 보조 인덱스 레코드에는 기본 키가 들어 있어, 기본 키를 읽는 데 [클러스터드 인덱스](clustered-index)를 다시 찾지 않습니다. 이 시뮬레이션에서는 루트와 잎, 2번 읽어 답합니다.",
        ],
        note: {
          kind: "cost",
          text: "읽기만 하는 컬럼을 키에 넣으면 그 값이 인덱스 위쪽 페이지에도 들어갑니다. 그렇다면 찾는 데 쓰지 않는 컬럼은 잎에만 둘 수 있을까요?",
        },
      },
      {
        keyword: "INCLUDE",
        title: "검색 키가 아닌 컬럼은 INCLUDE로 붙이기",
        scene: "by-payload",
        body: [
          "PostgreSQL 11부터 CREATE INDEX의 **INCLUDE**로 검색 키가 아닌 컬럼을 인덱스에 담을 수 있습니다. 이런 payload 컬럼은 B-tree 위쪽 레벨에서 늘 잘려 나가 위쪽 튜플을 작게 유지하고, 검색을 이끄는 데 쓰이지 않습니다. SQL Server도 비클러스터드 인덱스의 잎 레벨에만 키가 아닌 열을 담는 included column을 둡니다.",
          "이 시뮬레이션에서 amount로만 거르면 잎 3쪽을 모두 읽습니다. 실행 기록에서 WHERE amount = 4242는 INCLUDE 인덱스 전체를 Parallel Index Only Scan으로 읽고, 프로세스마다 평균 66,666행을 걸러 냈습니다.",
        ],
        note: {
          kind: "cost",
          text: "INCLUDE 컬럼은 테이블 데이터를 인덱스에 한 벌 더 저장합니다. PostgreSQL 문서는 넓은 컬럼일수록 조심하라고 하고, INCLUDE 인덱스는 B-tree 중복 제거를 쓰지 못한다고 설명합니다. 실행 기록에서 행 20만 개의 (customer_id) 인덱스는 169쪽, (customer_id) INCLUDE (amount) 인덱스는 554쪽이었고, 이 차이에는 중복 제거 여부도 섞여 있습니다. 그런데 PostgreSQL에서는 인덱스에 컬럼이 다 있어도 힙을 읽을 때가 있습니다. 왜일까요?",
        },
      },
      {
        keyword: "visibility map",
        title: "all-visible이 아닌 페이지는 힙에서 확인하기",
        scene: "vm-empty",
        body: [
          "PostgreSQL은 힙 페이지마다 모든 행이 모든 트랜잭션에 보일 만큼 오래됐는지를 **visibility map**의 비트로 기록합니다. Index Only Scan은 인덱스 항목을 찾은 뒤 그 힙 페이지의 비트를 봅니다. 비트가 꺼져 있으면 힙을 읽어 행이 보이는지 확인하고, 이때는 일반 인덱스 스캔보다 나을 것이 없습니다.",
          "이 시뮬레이션에서는 아직 VACUUM하지 않아 비트가 모두 꺼져 있고, 행 4개를 모두 힙에서 확인합니다. 실행 기록에서 VACUUM 전에는 플래너가 Index Only Scan 대신 Bitmap Heap Scan을 골랐고, Index Only Scan을 강제하자 힙을 100번 확인했습니다.",
        ],
        note: {
          kind: "limit",
          text: "비트가 켜져 있어야 힙을 건너뜁니다. 그렇다면 비트는 언제 켜지고 언제 꺼질까요?",
        },
      },
      {
        keyword: "VACUUM",
        title: "VACUUM 뒤 바뀐 페이지만 확인하기",
        scene: "vm-one-changed",
        body: [
          "visibility map 비트는 **VACUUM**만 켜고, 페이지의 데이터를 바꾸는 작업은 무엇이든 그 비트를 끕니다. 행의 옛 버전이 남는 이유는 [MVCC](mvcc)에서 다룹니다. PostgreSQL 문서는 힙 페이지 상당수의 비트가 켜져 있을 만큼 테이블이 천천히 바뀔 때만 Index Only Scan이 이득이라고 설명합니다.",
          "이 시뮬레이션에서는 VACUUM 뒤 id 8을 고쳐 힙 2쪽의 비트만 꺼져 있습니다. B2, B5, B11은 인덱스에서 바로 답하고 B8만 힙에서 확인합니다.",
        ],
        note: {
          kind: "cost",
          text: "VACUUM이 쓰기를 따라가지 못하면 커버링 인덱스의 이득이 줄어듭니다. MySQL InnoDB도 보조 인덱스 레코드가 삭제 표시됐거나 더 새 트랜잭션이 그 페이지를 고쳤으면 커버링을 쓰지 않고 클러스터드 인덱스에서 행을 찾습니다. 실제 DB에서는 얼마나 차이가 날까요?",
        },
      },
      {
        keyword: "Heap Fetches",
        title: "PostgreSQL 17과 MySQL 8.4에서 재기",
        scene: "run",
        body: [
          "이 장면은 postgres:17.12와 mysql:8.4.13으로 기록한 실행입니다. 자동 VACUUM을 끈 표에 행 20만 개를 넣고, (customer_id) INCLUDE (amount) 인덱스로 고객 1명의 100행을 읽었습니다. VACUUM 전에는 플래너가 Bitmap Heap Scan을 골라, enable_bitmapscan과 enable_seqscan을 꺼 Index Only Scan을 강제하자 EXPLAIN ANALYZE의 **Heap Fetches**가 100이었습니다. VACUUM 뒤에는 플래너가 Index Only Scan을 골랐고 Heap Fetches는 0이었습니다. 200행을 UPDATE하자 힙 4,086쪽 중 3,882쪽만 all-visible로 남았고 Heap Fetches는 16이었습니다. 다시 VACUUM하자 0이 됐습니다.",
          "MySQL 8.4.13에서 같은 조회는 (customer_id) 인덱스로 행마다 클러스터드 인덱스를 다시 찾아 버퍼 풀 페이지 요청이 408번이었습니다. (customer_id, amount) 인덱스를 더하자 EXPLAIN에 Using index가 붙고 Covering index lookup으로 11번이었습니다. 요청 수는 서버 전역 카운터 Innodb_buffer_pool_read_requests를 조회 앞뒤로 읽은 차이입니다. 같은 계획인 SELECT id, customer_id도 인덱스를 더하기 전 8번, 더한 뒤 55번으로 잴 때마다 달라, 자릿수 차이로 봅니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Index scan",
        gloss:
          "Finding matching entries in an index, then reading the other columns from the table's rows.",
      },
      {
        term: "Covering index",
        gloss:
          "An index that holds every column a query reads, so the query is answered without reading the table.",
      },
      {
        term: "Index Only Scan",
        gloss: "The PostgreSQL plan node that reads the index alone and skips the heap.",
      },
      {
        term: "INCLUDE",
        gloss:
          "The CREATE INDEX clause that stores non-key columns in the index leaves, since PostgreSQL 11.",
      },
      {
        term: "Visibility map",
        gloss:
          "PostgreSQL's bit per heap page recording whether every row on it is visible to all transactions (all-visible).",
      },
      {
        term: "VACUUM",
        gloss: "The only PostgreSQL operation that sets visibility map bits.",
      },
      {
        term: "Heap Fetches",
        gloss:
          "How many times an Index Only Scan visited the heap for pages that weren't all-visible, as EXPLAIN ANALYZE reports.",
      },
    ],
    chapters: [
      {
        keyword: "Index scan",
        title: "Find in the index, read the column from the heap",
        scene: "index-scan",
        body: [
          "We read customer_id and amount for customer B's orders. With an index on customer_id only, the database finds the matching entries in the index and reads amount from the heap page that holds each row. This is an **index scan**.",
          "Except for the last one, the scenes are a simulation model, not a real database, and a page holds four entries. In this simulation the scan reads the root and a leaf, then the heap for each of four rows, six reads in all. In the recorded run (PostgreSQL 17.12), reading one customer's 100 rows of 200,000 took a Bitmap Heap Scan over 100 heap blocks.",
        ],
        note: {
          kind: "limit",
          text: "Each row found costs one more heap page. So what if amount were in the index too?",
        },
      },
      {
        keyword: "Covering index",
        title: "Put every column the query reads in the index",
        scene: "covering",
        body: [
          "When every column a query reads is in the index, the query can be answered without reading the table. An index designed to include the columns a frequent query needs is a **covering index**. PostgreSQL calls such a plan an **Index Only Scan**, and [B-tree indexes](b-tree-index) always support it. GIN indexes don't, because each entry typically holds only part of the original value.",
          "MySQL marks a read from the index tree alone with __Using index__ in EXPLAIN's Extra column. An InnoDB secondary index record holds the primary key, so reading the primary key doesn't search the [clustered index](clustered-index) again. In this simulation the query is answered in two reads: the root and a leaf.",
        ],
        note: {
          kind: "cost",
          text: "A column put in the key only to be read is stored in the index's upper pages too. So can a column that isn't searched on live in the leaves only?",
        },
      },
      {
        keyword: "INCLUDE",
        title: "Attach non-key columns with INCLUDE",
        scene: "by-payload",
        body: [
          "Since PostgreSQL 11, the **INCLUDE** clause of CREATE INDEX stores columns that are not part of the search key. Suffix truncation always removes these payload columns from upper B-tree levels, keeping upper tuples small, and they never guide an index scan. SQL Server likewise adds included (nonkey) columns to the leaf level of a nonclustered index.",
          "In this simulation filtering on amount alone reads all three leaves. In the recorded run, WHERE amount = 4242 read the whole INCLUDE index with a Parallel Index Only Scan and filtered out an average of 66,666 rows per process.",
        ],
        note: {
          kind: "cost",
          text: "INCLUDE columns store a second copy of table data in the index. The PostgreSQL docs advise being conservative, especially with wide columns, and INCLUDE indexes can never use B-tree deduplication. In the recorded run, with 200,000 rows the (customer_id) index took 169 pages and (customer_id) INCLUDE (amount) took 554, a gap that deduplication is part of. Yet on PostgreSQL a query can visit the heap even when the index has every column. Why?",
        },
      },
      {
        keyword: "Visibility map",
        title: "Check pages that aren't all-visible in the heap",
        scene: "vm-empty",
        body: [
          "For each heap page, PostgreSQL records in a bit of the **visibility map** whether all rows on it are old enough to be visible to all transactions. An Index Only Scan checks that bit for the heap page of each entry it finds. If the bit is not set, it visits the heap to check the row's visibility, and gains nothing over a plain index scan.",
          "In this simulation nothing has been vacuumed yet, so every bit is off and all four rows are checked in the heap. In the recorded run the planner chose a Bitmap Heap Scan over an Index Only Scan before VACUUM, and a forced Index Only Scan visited the heap 100 times.",
        ],
        note: {
          kind: "limit",
          text: "Only a set bit lets the scan skip the heap. So when are the bits set, and when are they cleared?",
        },
      },
      {
        keyword: "VACUUM",
        title: "After VACUUM, check only the changed page",
        scene: "vm-one-changed",
        body: [
          "Visibility map bits are set only by **VACUUM**, and cleared by any data-modifying operation on a page. Why old row versions linger is covered under [MVCC](mvcc). The PostgreSQL docs explain that an Index Only Scan wins only when a significant fraction of the heap pages have their all-visible bits set, which takes a table that changes slowly enough.",
          "In this simulation id 8 was updated after VACUUM, so only heap page 2 has its bit off. B2, B5 and B11 are answered from the index, and only B8 is checked in the heap.",
        ],
        note: {
          kind: "cost",
          text: "When VACUUM falls behind the writes, the covering index gains less. MySQL InnoDB has a similar rule: when a secondary index record is delete-marked or its page was updated by a newer transaction, it doesn't use the covering index technique and looks the row up in the clustered index. So how large is the difference on real databases?",
        },
      },
      {
        keyword: "Heap Fetches",
        title: "Measure it on PostgreSQL 17 and MySQL 8.4",
        scene: "run",
        body: [
          "This scene was recorded on postgres:17.12 and mysql:8.4.13. A table with autovacuum off got 200,000 rows, and one customer's 100 rows were read through a (customer_id) INCLUDE (amount) index. Before VACUUM the planner chose a Bitmap Heap Scan, and an Index Only Scan forced by turning off enable_bitmapscan and enable_seqscan showed **Heap Fetches** of 100 in EXPLAIN ANALYZE. After VACUUM the planner chose the Index Only Scan, with Heap Fetches of 0. Updating 200 rows left only 3,882 of 4,086 heap pages all-visible, and Heap Fetches was 16. After another VACUUM it was 0.",
          "On MySQL 8.4.13 the same query through a (customer_id) index looked each row up again in the clustered index, with 408 buffer pool page requests. With a (customer_id, amount) index added, EXPLAIN showed Using index, and the Covering index lookup took 11. The counts are differences of the server-wide Innodb_buffer_pool_read_requests counter read before and after each query. SELECT id, customer_id, with the same plan both times, took 8 before the index was added and 55 after, so read them as orders of magnitude.",
        ],
      },
    ],
  },
};
