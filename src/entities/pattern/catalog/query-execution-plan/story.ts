import type { SceneId } from "@/entities/pattern/catalog/query-execution-plan/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/query-execution-plan.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/query-execution-plan에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12와 mysql:8.4.13 기본 설정, 호스트의 Node 24 클라이언트).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded plans the chapter's animation replays. */
  readonly scene: SceneId;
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
        term: "EXPLAIN",
        gloss:
          "쿼리를 실행하지 않고 옵티마이저가 고른 계획을 노드 트리와 예상 비용, 예상 행 수로 보여 주는 명령입니다.",
      },
      {
        term: "EXPLAIN ANALYZE",
        gloss:
          "쿼리를 실제로 실행하고 노드마다 실제 행 수와 시간을 예상 옆에 보여 주는 명령입니다.",
      },
      {
        term: "loops",
        gloss:
          "노드가 실행된 횟수입니다. PostgreSQL은 실제 행 수와 시간을 실행 한 번의 평균으로 보여 줍니다.",
      },
      {
        term: "Index Only Scan",
        gloss:
          "PostgreSQL에서 인덱스만으로 답하고, 가시성 맵으로 확인되면 테이블(힙)을 읽지 않는 스캔 노드입니다.",
        slug: "covering-index",
      },
      {
        term: "선택도",
        gloss:
          "조건이 전체 행 중 얼마를 고르는지의 비율로, 옵티마이저가 행 수를 추정하는 바탕입니다.",
      },
      {
        term: "플래너 통계",
        gloss:
          "ANALYZE가 표본으로 모은 값의 분포입니다. 가장 흔한 값과 그 비율, 히스토그램이 pg_stats에 남습니다.",
      },
    ],
    chapters: [
      {
        keyword: "EXPLAIN",
        title: "실행하지 않고 계획만 보기",
        scene: "explain",
        body: [
          "**EXPLAIN**은 옵티마이저가 고른 계획을 노드 트리로 보여 줍니다. 줄마다 노드 종류와 예상 비용, 예상 행 수가 붙고, 쿼리는 실행하지 않습니다. 비용은 첫 행을 내기 전까지의 시작 비용과 모든 행을 낸 총비용, 두 값입니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. Docker의 PostgreSQL 17.12(기본 설정)에 orders 100만 행을 넣고, customer_id 인덱스 없이 customer_id = 42를 물었습니다. 계획은 워커 2개를 쓰는 __Gather__ 아래 Parallel Seq Scan이었고, 예상 행은 Gather에서 100이었습니다. EXPLAIN은 2.5ms에 끝났습니다.",
        ],
        note: {
          kind: "limit",
          text: "예상은 통계로 계산한 값이라 틀릴 수 있습니다. 실제로 몇 행을 읽고 얼마나 걸렸는지는 어떻게 볼까요?",
        },
      },
      {
        keyword: "EXPLAIN ANALYZE",
        title: "실행해서 실제 값과 맞춰 보기",
        scene: "analyze",
        body: [
          "**EXPLAIN ANALYZE**는 쿼리를 실제로 실행하고, 노드마다 실제 행 수와 시간을 예상 옆에 붙입니다. BUFFERS를 더하면 노드가 읽은 버퍼 수가 나와 I/O가 많은 부분을 찾을 수 있습니다. PostgreSQL 문서는 예상 행 수가 실제에 가까운지를 가장 먼저 보라고 합니다.",
          "같은 쿼리에서 Parallel Seq Scan은 rows=33 **loops**=3이었습니다. 실제 행과 시간, 필터가 버린 행은 실행 한 번의 평균이라 loops를 곱해 읽습니다. PostgreSQL 17은 평균 행 수를 정수로 반올림해 보여 주므로, 33 × 3은 Gather가 돌려준 100과 꼭 맞지 않습니다. 프로세스 3개가 평균 333,300행씩 필터로 버렸고(__Rows Removed by Filter__), 100행을 돌려주는 데 버퍼 17,242개와 14ms가 들었습니다.",
        ],
        note: {
          kind: "cost",
          text: "EXPLAIN ANALYZE는 쿼리를 정말 실행합니다. DELETE를 BEGIN 안에서 EXPLAIN ANALYZE하자 그 트랜잭션에서 고객 42의 주문이 0행이 됐고, ROLLBACK 뒤 100행으로 돌아왔습니다. 필터가 거의 모든 행을 버리는 스캔은 어떻게 줄일까요?",
        },
      },
      {
        keyword: "Index Only Scan",
        title: "인덱스로 읽는 양 줄이기",
        scene: "scans",
        body: [
          "customer_id에 인덱스를 만들자 같은 쿼리가 __Bitmap Heap Scan__으로 바뀌었습니다. 인덱스에서 100행의 위치를 찾고 힙 블록 100개를 읽어, 버퍼 103개와 0.04ms가 들었습니다.",
          "customer_id만 읽게 바꾸고 VACUUM한 뒤에는 **Index Only Scan**이 됐습니다. Heap Fetches 0으로 테이블을 읽지 않았고, 버퍼 4개와 0.01ms였습니다.",
          "MySQL 8.4.13에서도 같은 차이가 EXPLAIN에 보입니다. 인덱스가 없을 때 type은 전체 테이블 스캔인 ALL, 예상 rows는 991,982였고, 인덱스를 만들자 type이 ref, rows가 100이 됐습니다.",
        ],
        note: {
          kind: "limit",
          text: "인덱스가 있어도 옵티마이저가 늘 쓰지는 않습니다. 같은 쿼리 모양에서 무엇이 계획을 가를까요?",
        },
      },
      {
        keyword: "선택도",
        title: "값에 따라 달라지는 계획",
        scene: "selectivity",
        body: [
          "조건이 전체 행 중 얼마를 고르는지를 **선택도**라고 합니다. 옵티마이저는 통계로 노드마다 행 수를 추정하고, 그 추정으로 계획마다 비용을 매깁니다.",
          "status에 인덱스를 두고 값만 바꿨습니다. 'pending'(0.1%)은 예상 833행, 실제 1,000행으로 Index Scan 0.09ms, 'cancelled'(4%)는 예상 40,300행으로 Index Scan 23ms였습니다. 'shipped'(96%)는 예상 958,867행으로 Seq Scan을 골라 79ms였습니다.",
          "MySQL 8.4.13은 'shipped'를 495,991행으로 추정하고 인덱스 조회를 골랐습니다. 실제로는 959,040행을 돌려주며 540ms가 걸렸고, IGNORE INDEX로 테이블 스캔을 강제하자 189ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "계획은 추정을 따라 갈립니다. 추정의 바탕인 통계가 데이터와 어긋나면 어떻게 될까요?",
        },
      },
      {
        keyword: "플래너 통계",
        title: "오래된 통계가 만든 잘못된 조인",
        scene: "stats",
        body: [
          "**플래너 통계**는 ANALYZE가 표본으로 모은 값의 분포입니다. 가장 흔한 값(most_common_vals)과 그 비율, 히스토그램이 pg_stats에 남고, 갓 모은 값도 근사치입니다. 자동 VACUUM은 마지막 ANALYZE 뒤 바뀐 행이 50 + 0.1 × 행 수(기본값)를 넘으면 ANALYZE를 실행합니다.",
          "자동 VACUUM을 끈 테이블에 shipped 10만 행을 넣고 ANALYZE한 뒤, pending 10만 행을 더 넣었습니다. 통계에는 shipped 100%만 남아 pending 주문의 예상 행이 1이었습니다. 플래너는 __Nested Loop__를 골라 고객 Index Scan을 100,000번(loops=100,000) 반복했고, 버퍼 300,718개와 50ms가 들었습니다.",
          "ANALYZE 뒤 예상은 100,230행이 됐고, 계획은 __Hash Join__으로 바뀌어 버퍼 782개와 18ms였습니다. PostgreSQL 문서는 자주 바뀌는 테이블일수록 통계 갱신이 더 유용하다고 하고, 인덱스 사용을 살피기 전에 언제나 ANALYZE부터 하라고 합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "EXPLAIN",
        gloss:
          "Shows the plan the optimizer chose as a tree of nodes with estimated costs and rows, without running the query.",
      },
      {
        term: "EXPLAIN ANALYZE",
        gloss: "Runs the query and shows each node's actual rows and time next to the estimates.",
      },
      {
        term: "loops",
        gloss:
          "How many times a node ran. PostgreSQL shows actual rows and time as per-execution averages.",
      },
      {
        term: "Index Only Scan",
        gloss:
          "The PostgreSQL scan node that answers from the index and skips the table (heap) when the visibility map allows.",
        slug: "covering-index",
      },
      {
        term: "Selectivity",
        gloss:
          "The share of rows a condition picks, which the optimizer's row estimates are built on.",
      },
      {
        term: "Planner statistics",
        gloss:
          "The value distribution ANALYZE collects from a sample: most common values with their frequencies, and a histogram, kept in pg_stats.",
      },
    ],
    chapters: [
      {
        keyword: "EXPLAIN",
        title: "See the plan without running the query",
        scene: "explain",
        body: [
          "**EXPLAIN** shows the plan the optimizer chose as a tree of nodes. Each line carries the node type, the estimated cost and the estimated rows, and the query does not run. The cost has two values: the start-up cost before the first row and the total cost to return all rows.",
          "This scene is a local run recorded on one machine. PostgreSQL 17.12 in Docker (default settings) held 1,000,000 orders, and the query asked for customer_id = 42 with no index on customer_id. The plan was a Parallel Seq Scan under a __Gather__ with two workers, and the Gather expected 100 rows. EXPLAIN finished in 2.5 ms.",
        ],
        note: {
          kind: "limit",
          text: "Estimates come from statistics and can be wrong. How do you see how many rows were really read and how long it took?",
        },
      },
      {
        keyword: "EXPLAIN ANALYZE",
        title: "Run it and compare with reality",
        scene: "analyze",
        body: [
          "**EXPLAIN ANALYZE** runs the query and adds each node's actual rows and time next to the estimates. With BUFFERS it also shows the buffers each node read, which points at the I/O-heavy parts. The PostgreSQL docs say the first thing to look for is whether the estimated row counts are close to reality.",
          "For the same query the Parallel Seq Scan showed rows=33 **loops**=3. Actual rows, time and rows removed by the filter are averages per execution, so multiply by loops. PostgreSQL 17 rounds the average row count to a whole number, so 33 × 3 does not quite match the 100 rows the Gather returned. The three processes threw away 333,300 rows each on average with the filter (__Rows Removed by Filter__), and returning 100 rows took 17,242 buffers and 14 ms.",
        ],
        note: {
          kind: "cost",
          text: "EXPLAIN ANALYZE really runs the query. After EXPLAIN ANALYZE of a DELETE inside BEGIN, customer 42 had 0 orders in that transaction, and 100 again after ROLLBACK. How do you shrink a scan whose filter throws away almost every row?",
        },
      },
      {
        keyword: "Index Only Scan",
        title: "Read less with an index",
        scene: "scans",
        body: [
          "With an index on customer_id the same query became a __Bitmap Heap Scan__. It found the 100 rows in the index and read 100 heap blocks, taking 103 buffers and 0.04 ms.",
          "Selecting only customer_id after VACUUM made it an **Index Only Scan**. With Heap Fetches 0 it never read the table, taking 4 buffers and 0.01 ms.",
          "MySQL 8.4.13 shows the same difference in EXPLAIN. Without an index, type was ALL, a full table scan, with 991,982 estimated rows; with the index, type became ref with 100 rows.",
        ],
        note: {
          kind: "limit",
          text: "The optimizer does not always use an index that exists. With the same query shape, what decides the plan?",
        },
      },
      {
        keyword: "Selectivity",
        title: "A plan that changes with the value",
        scene: "selectivity",
        body: [
          "**Selectivity** is the share of rows a condition picks. The optimizer estimates each node's rows from statistics and costs each plan from those estimates.",
          "With an index on status, only the value changed. 'pending' (0.1%) was estimated at 833 rows, returned 1,000, and took 0.09 ms with an Index Scan; 'cancelled' (4%) was estimated at 40,300 rows and took 23 ms with an Index Scan. For 'shipped' (96%), estimated at 958,867 rows, the planner chose a Seq Scan, which took 79 ms.",
          "MySQL 8.4.13 estimated 495,991 rows for 'shipped' and chose the index lookup. It returned 959,040 rows in 540 ms; a table scan forced with IGNORE INDEX took 189 ms.",
        ],
        note: {
          kind: "limit",
          text: "Plans follow the estimates. What happens when the statistics behind them no longer match the data?",
        },
      },
      {
        keyword: "Planner statistics",
        title: "A wrong join from stale statistics",
        scene: "stats",
        body: [
          "**Planner statistics** are the value distribution ANALYZE collects from a sample. The most common values (most_common_vals) with their frequencies and a histogram are kept in pg_stats, and they are approximate even when fresh. Autovacuum runs ANALYZE once the rows changed since the last one exceed 50 + 0.1 × the row count (the defaults).",
          "A table with autovacuum off got 100,000 shipped rows and an ANALYZE, then 100,000 pending rows. The statistics still said shipped 100%, so pending orders were estimated at 1 row. The planner chose a __Nested Loop__ that repeated an Index Scan on customers 100,000 times (loops=100,000), taking 300,718 buffers and 50 ms.",
          "After ANALYZE the estimate was 100,230 rows, and the plan became a __Hash Join__ with 782 buffers and 18 ms. The PostgreSQL docs say statistics updates are more useful for heavily-updated tables, and to always run ANALYZE before examining index usage.",
        ],
      },
    ],
  },
};
