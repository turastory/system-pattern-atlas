import type { Scenario } from "@/entities/pattern/catalog/composite-index-order/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/composite-index-order.tsv (guide.ts와 같은 주장만 씁니다)
// "run" 장면은 research/verify/composite-index-order에서 mysql:8.4.13, postgres:17.12,
// postgres:18(18.7)로 기록한 실행이고, 나머지는 모델입니다.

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
        term: "왼쪽 접두사",
        gloss:
          "복합 인덱스의 첫 컬럼부터 빈틈없이 이어진 앞부분 컬럼들로, 이 컬럼들의 조건으로 인덱스를 찾을 수 있습니다.",
      },
      {
        term: "범위 조건",
        gloss:
          ">, <, >=, <=, BETWEEN처럼 값의 구간을 거는 조건으로, 복합 인덱스에서 그 뒤 컬럼은 읽을 구간의 시작과 끝을 정하지 못합니다.",
      },
      {
        term: "접근 조건",
        gloss:
          "인덱스에서 읽을 구간의 시작과 끝을 정하는 조건입니다. 구간 안에서 거르기만 하는 조건은 필터 조건이라 부릅니다.",
      },
      {
        term: "Using filesort",
        gloss:
          "인덱스 순서로 ORDER BY를 대신하지 못해 MySQL이 따로 정렬할 때 EXPLAIN의 Extra에 붙는 표시입니다.",
      },
      {
        term: "전체 인덱스 스캔",
        gloss: "읽을 구간을 정하지 못해 인덱스 항목을 처음부터 끝까지 읽는 방식입니다.",
      },
      {
        term: "skip scan",
        gloss:
          "앞 컬럼 조건이 없을 때 앞 컬럼 값마다 인덱스를 다시 찾아 범위를 읽는 방식입니다. MySQL 8.0.13과 PostgreSQL 18부터 있습니다.",
      },
      {
        term: "key_len",
        gloss:
          "MySQL EXPLAIN에서 인덱스 키 중 쓴 부분의 바이트 수로, 복합 인덱스의 몇 번째 컬럼까지 썼는지 보여 줍니다.",
      },
    ],
    chapters: [
      {
        keyword: "왼쪽 접두사",
        title: "앞 컬럼부터 차례로 구간 좁히기",
        scene: "prefix",
        body: [
          "주문 표에 (customer_id, status, created_at) 인덱스가 있습니다. [B-트리 인덱스](b-tree-index)는 항목을 customer_id로 먼저 정렬하고, 같은 customer_id 안에서 status로, 같은 status 안에서 created_at으로 정렬합니다. customer_id = 2 AND status = 2에 맞는 항목은 이 순서 때문에 한곳에 모여 있습니다.",
          "MySQL 문서는 인덱스의 **왼쪽 접두사**만 행을 찾는 데 쓸 수 있다고 설명합니다. (col1, col2, col3) 인덱스는 (col1), (col1, col2), (col1, col2, col3) 조건으로 찾을 수 있습니다. 마지막 장을 빼면 장면은 실제 DB가 아니라 시뮬레이션 모델이고, 잎 하나에 항목 4개가 들어갑니다. 이 시뮬레이션에서는 한 번 찾아 내려간 뒤 항목 4개를 읽고, 4개 모두 결과입니다.",
        ],
        note: {
          kind: "limit",
          text: "조건이 모두 등호면 앞에서부터 구간이 계속 좁아집니다. 그렇다면 중간 컬럼에 범위 조건이 걸리면 어떻게 될까요?",
        },
      },
      {
        keyword: "범위 조건",
        title: "범위 조건 뒤 컬럼으로는 거르기만 하기",
        scene: "range-first",
        body: [
          "이번 인덱스는 (customer_id, created_at, status)이고, 조건은 customer_id = 2 AND created_at >= 5 AND status = 2입니다. created_at처럼 >=, <, BETWEEN으로 거는 **범위 조건**은 구간의 시작과 끝을 정하지만, 그 뒤 컬럼은 더 이상 구간을 좁히지 못합니다.",
          "MySQL 문서는 등호가 아닌 비교를 만나면 그 비교까지 쓰고 다음 키 부분은 보지 않는다고 설명합니다. PostgreSQL 17 문서도 그 오른쪽 컬럼의 조건은 인덱스 안에서 확인해 테이블 방문은 줄이지만, 읽을 구간은 줄이지 않는다고 설명합니다. PostgreSQL 18 문서는 skip scan을 쓸 수 있으면 그 오른쪽 조건도 다시 찾기에 써서 읽는 양을 줄일 수 있다고 덧붙입니다. 이 시뮬레이션에서는 created_at >= 5인 고객 2의 항목 4개를 모두 읽고 status = 2인 2개만 남깁니다.",
        ],
        note: {
          kind: "limit",
          text: "status는 구간 안에서 항목을 거르기만 합니다. 그렇다면 status와 created_at의 순서를 바꾸면 어떨까요?",
        },
      },
      {
        keyword: "접근 조건",
        title: "등호 컬럼을 앞에, 범위 컬럼을 뒤에 두기",
        scene: "eq-first",
        body: [
          "같은 쿼리를 (customer_id, status, created_at) 인덱스로 실행합니다. Use The Index, Luke!는 인덱스 구간의 시작과 끝을 정하는 조건을 **접근 조건**, 구간을 훑으며 거르기만 하는 조건을 필터 조건이라 부르고, 등호 먼저, 그다음 범위라는 경험칙을 제시합니다. 이 순서에서는 세 조건이 모두 접근 조건입니다.",
          "이 시뮬레이션에서는 항목 2개를 읽고 2개 모두 결과입니다. 실행 기록(MySQL 8.4.13, 100만 행)에서 같은 쿼리가 앞 장의 순서로는 항목 1,069개를 읽어 214개를 남겼고, 이 순서로는 214개만 읽었습니다.",
        ],
        note: {
          kind: "cost",
          text: "인덱스 하나는 한 가지 순서만 가집니다. 다른 조건 조합에 맞추려면 인덱스를 더 만들어야 하고, PostgreSQL 문서는 다중 컬럼 인덱스를 아껴 쓰라고 합니다. 그렇다면 조건이 아니라 ORDER BY에도 컬럼 순서가 영향을 줄까요?",
        },
      },
      {
        keyword: "Using filesort",
        title: "고정한 컬럼 다음 컬럼으로 정렬 생략하기",
        scene: "order",
        body: [
          "customer_id = 2 AND status = 2로 앞 두 컬럼을 고정하면, 남은 항목은 이미 created_at 순서입니다. ORDER BY created_at DESC LIMIT 2는 구간 끝에서 거꾸로 2개를 읽고 멈춥니다. PostgreSQL 문서는 ORDER BY와 맞는 인덱스가 있으면 나머지를 읽지 않고 첫 n행을 꺼낸다고 설명하고, MySQL 문서도 key_part1 = 상수 ORDER BY key_part2를 정렬 없이 처리하는 예로 듭니다. 마지막으로 본 키 다음부터 이어 읽는 [키셋 페이지네이션](keyset-pagination)도 정렬 키와 같은 순서의 인덱스가 필요합니다.",
          "인덱스로 정렬을 대신하지 못하면 MySQL은 EXPLAIN의 Extra에 **Using filesort**를 표시하고 따로 정렬합니다. 이 시뮬레이션에서는 정렬 없이 항목 2개만 읽습니다.",
        ],
        note: {
          kind: "limit",
          text: "고정한 컬럼과 정렬 컬럼 사이에 조건 없는 컬럼이 끼면 정렬이 돌아옵니다. 실행 기록에서 status 조건을 뺀 customer_id = 42 ORDER BY created_at DESC LIMIT 10은 MySQL이 Using filesort로 항목 5,000개를 읽어 정렬했고, PostgreSQL 17.12도 Sort 노드로 5,000행을 정렬했습니다. status IN (1, 2)도 정렬이 필요했습니다. 그렇다면 앞 컬럼 조건이 아예 없으면 어떻게 될까요?",
        },
      },
      {
        keyword: "전체 인덱스 스캔",
        title: "앞 컬럼 조건 없이 인덱스 전체 읽기",
        scene: "full-scan",
        body: [
          "조건이 status = 2 AND created_at >= 5뿐이면 customer_id 조건이 없습니다. 맞는 항목이 고객마다 흩어져 있어 읽을 구간을 하나로 정하지 못합니다. PostgreSQL 17 문서는 이때도 인덱스를 쓸 수는 있지만 인덱스 전체를 훑어야 해서, 대부분 플래너가 순차 스캔을 고른다고 설명합니다.",
          "읽을 구간 없이 인덱스를 처음부터 끝까지 읽는 방식이 **전체 인덱스 스캔**입니다. MySQL 문서는 이 방식이 두 가지로 쓰인다고 설명합니다. 쿼리가 인덱스 컬럼만 읽어 [커버링 인덱스](covering-index)로 답할 수 있으면 인덱스만 읽고, 그렇지 않으면 인덱스 순서대로 테이블 행을 찾아 읽습니다. 실행 기록에서 PostgreSQL 17.12는 인덱스 컬럼만 읽는 이 조회에 문서가 대부분의 경우라고 한 순차 스캔 대신 Index Only Scan을 골라 인덱스 전체(버퍼 3,835개)를 읽었고, SELECT *에는 병렬 순차 스캔을 골랐습니다. 이 시뮬레이션에서는 항목 24개를 모두 읽고 6개가 결과입니다.",
        ],
        note: {
          kind: "limit",
          text: "맞는 항목은 고객마다 몇 개씩 모여 있는데도 그 사이의 항목까지 모두 읽습니다. 그렇다면 고객마다 그 자리로 바로 찾아 들어가면 어떨까요?",
        },
      },
      {
        keyword: "skip scan",
        title: "앞 컬럼 값마다 다시 찾아 들어가기",
        scene: "skip-scan",
        body: [
          "MySQL 8.0.13부터 옵티마이저는 첫 컬럼 조건이 없어도 첫 컬럼의 값마다 범위를 만들어 따로 스캔하는 **skip scan**을 쓸 수 있습니다. 쿼리가 테이블 하나만, 인덱스 컬럼만 참조하는 등 조건을 채워야 하고, EXPLAIN의 Extra에 Using index for skip scan이 표시됩니다. PostgreSQL은 18에서 btree skip scan을 더했습니다.",
          "이 시뮬레이션은 찾을 때마다 모든 조건을 쓰는 PostgreSQL 18 문서의 방식을 따릅니다. 이 시뮬레이션에서는 고객 3명마다 한 번씩, 3번 찾아 항목 6개만 읽습니다. 실행 기록에서 고객 200명인 표의 이 조회는 MySQL 8.4.13이 skip scan으로 401번 찾아 항목 200,000개를 읽었고, skip scan을 끄자 100만 개를 읽었습니다. MySQL은 status = 2까지만 범위로 쓰고 created_at은 걸렀습니다. MySQL 문서의 예시도 첫 키 부분의 값과 둘째 키 부분의 조건으로 범위를 만듭니다. PostgreSQL 18.7은 EXPLAIN ANALYZE에 Index Searches 202를 보이며 버퍼 934개를 읽어, 17.12의 3,835개보다 적었습니다.",
        ],
        note: {
          kind: "cost",
          text: "다시 찾는 횟수는 앞 컬럼의 서로 다른 값 수만큼 늘어납니다. PostgreSQL 18 문서는 앞 컬럼 값이 아주 적어 인덱스 대부분을 건너뛸 수 있을 때만 이 방식을 쓴다고 설명합니다. 실행 기록에서 고객이 50,000명이면 MySQL과 PostgreSQL 18.7 모두 skip scan 대신 인덱스 전체를 읽었고, MySQL에서 힌트로 강제한 skip scan은 100,001번 찾았습니다. 그렇다면 쿼리가 어느 컬럼까지 구간을 좁혔는지는 어떻게 확인할까요?",
        },
      },
      {
        keyword: "key_len",
        title: "MySQL 8.4와 PostgreSQL 17, 18에서 재기",
        scene: "run",
        body: [
          "이 장면은 mysql:8.4.13, postgres:17.12, postgres:18(18.7)로 기록한 실행입니다. orders에 100만 행(고객 200명, 고객마다 5,000건, 상태 5가지)을 넣고, (customer_id, status, created_at) 인덱스로 인덱스 컬럼만 읽는 조회를 실행했습니다. MySQL EXPLAIN의 **key_len**은 복합 키에서 쓴 부분의 바이트 수입니다. INT는 4바이트, TINYINT는 1바이트, DATETIME은 5바이트라 customer_id까지는 4, status까지는 5, created_at까지는 10입니다. NULL을 허용하는 컬럼은 1바이트가 더 붙습니다.",
          "customer_id = 42는 key_len 4로 항목 5,000개, status = 2를 더하면 5로 1,000개, created_at 범위까지 더하면 10으로 214개를 읽었습니다. key_len만으로는 부족한 경우도 있었습니다. status >= 2로 범위를 앞당기자 key_len은 10 그대로였지만 항목 3,214개를 읽어 856개를 남겼고, (customer_id, created_at, status) 인덱스도 key_len 10으로 1,069개를 읽어 214개를 남겼습니다. 읽은 항목 수는 FLUSH STATUS 뒤에 잰 Handler_read_next입니다. PostgreSQL 17.12에서는 같은 세 쿼리가 버퍼 5개, 16개, 9개를 읽었습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Leftmost prefix",
        gloss:
          "The leading columns of a composite index, from the first one without gaps; conditions on them can be used to look up rows.",
      },
      {
        term: "Range condition",
        gloss:
          "A condition such as >, <, >=, <= or BETWEEN; in a composite index, the columns after it don't set where the range read starts and stops.",
      },
      {
        term: "Access predicate",
        gloss:
          "A condition that sets where an index range scan starts and stops. One that only filters entries inside the range is a filter predicate.",
      },
      {
        term: "Using filesort",
        gloss:
          "What MySQL's EXPLAIN shows in Extra when the index order can't satisfy ORDER BY and an extra sort pass runs.",
      },
      {
        term: "Full index scan",
        gloss: "Reading every index entry from first to last, because no range can be bounded.",
      },
      {
        term: "Skip scan",
        gloss:
          "With no condition on the leading column, searching the index again for each of its values and reading a range there. Since MySQL 8.0.13 and PostgreSQL 18.",
      },
      {
        term: "key_len",
        gloss:
          "The length in bytes of the index key MySQL's EXPLAIN says it used, which tells how many parts of a composite key were used.",
      },
    ],
    chapters: [
      {
        keyword: "Leftmost prefix",
        title: "Narrow the range column by column from the left",
        scene: "prefix",
        body: [
          "An orders table has an index on (customer_id, status, created_at). The [B-tree index](b-tree-index) sorts entries by customer_id first, then by status within one customer_id, then by created_at within one status. Because of that order, the entries for customer_id = 2 AND status = 2 sit together.",
          "The MySQL manual explains that any **leftmost prefix** of the index can be used to look up rows: an index on (col1, col2, col3) serves conditions on (col1), (col1, col2) and (col1, col2, col3). Except for the last one, the scenes are a simulation model, not a real database, and a leaf holds four entries. In this simulation one descent is followed by four entries read, all four of them rows of the result.",
        ],
        note: {
          kind: "limit",
          text: "While every condition is an equality, each column narrows the range further. So what happens when a column in the middle gets a range condition?",
        },
      },
      {
        keyword: "Range condition",
        title: "Columns after a range only filter",
        scene: "range-first",
        body: [
          "This time the index is (customer_id, created_at, status) and the query is customer_id = 2 AND created_at >= 5 AND status = 2. A **range condition** like >=, < or BETWEEN on created_at sets where the range starts and stops, but the columns after it can't narrow it any further.",
          "The MySQL manual says that for a comparison other than equality the optimizer uses it but considers no more key parts. The PostgreSQL 17 docs likewise say that constraints on columns to the right are checked in the index, which saves visits to the table, but don't reduce the portion of the index scanned. The PostgreSQL 18 docs add that when skip scan applies, those constraints are used in its repeated searches too and can reduce what is read. In this simulation all four entries of customer 2 with created_at >= 5 are read, and only the two with status = 2 are kept.",
        ],
        note: {
          kind: "limit",
          text: "Status only filters entries inside the range. So what if status and created_at swap places?",
        },
      },
      {
        keyword: "Access predicate",
        title: "Equality columns first, the range column last",
        scene: "eq-first",
        body: [
          "The same query runs on an index on (customer_id, status, created_at). Use The Index, Luke! calls the conditions that set where an index range scan starts and stops **access predicates**, and those that only filter entries during the scan filter predicates; its rule of thumb is to index for equality first, then for ranges. In this order all three conditions are access predicates.",
          "In this simulation two entries are read and both are rows of the result. In the recorded run (MySQL 8.4.13, 1,000,000 rows) the same query read 1,069 entries to keep 214 with the previous chapter's order, and read only 214 with this one.",
        ],
        note: {
          kind: "cost",
          text: "An index has one column order. Another combination of conditions needs another index, and the PostgreSQL docs say multicolumn indexes should be used sparingly. So does the column order matter for ORDER BY as well as for conditions?",
        },
      },
      {
        keyword: "Using filesort",
        title: "Skip the sort on the column after the fixed ones",
        scene: "order",
        body: [
          "With the first two columns fixed by customer_id = 2 AND status = 2, the remaining entries are already in created_at order. ORDER BY created_at DESC LIMIT 2 reads two entries backwards from the end of the range and stops. The PostgreSQL docs explain that with an index matching the ORDER BY, the first n rows are retrieved directly without scanning the remainder, and the MySQL manual gives key_part1 = constant ORDER BY key_part2 as a case the index serves without sorting. [Keyset pagination](keyset-pagination), which resumes after the last key seen, also needs an index in the order of its sort key.",
          "When the index can't replace the sort, MySQL shows **Using filesort** in EXPLAIN's Extra column and sorts in an extra pass. In this simulation only two entries are read, with no sort.",
        ],
        note: {
          kind: "limit",
          text: "A column without a condition between the fixed columns and the sort column brings the sort back. In the recorded run customer_id = 42 ORDER BY created_at DESC LIMIT 10, without the status condition, read 5,000 entries and sorted them with Using filesort on MySQL, and PostgreSQL 17.12 sorted 5,000 rows in a Sort node. status IN (1, 2) needed a sort too. So what if there is no condition on the leading column at all?",
        },
      },
      {
        keyword: "Full index scan",
        title: "Read the whole index without the leading column",
        scene: "full-scan",
        body: [
          "With only status = 2 AND created_at >= 5 there is no condition on customer_id. The matching entries are spread over every customer, so no single range can be bounded. The PostgreSQL 17 docs explain that the index could still be used, but the entire index would have to be scanned, so in most cases the planner prefers a sequential table scan.",
          "Reading the index from first entry to last without a bounded range is a **full index scan**. The MySQL manual describes two ways it happens. When the query reads only indexed columns and the index can answer it as a [covering index](covering-index), only the index is read; otherwise rows of the table are looked up in index order. In the recorded run PostgreSQL 17.12 answered this query, which reads only indexed columns, with an Index Only Scan over the whole index (3,835 buffers) rather than the sequential scan the docs expect in most cases, and chose a parallel sequential scan for SELECT *. In this simulation all 24 entries are read and 6 are rows of the result.",
        ],
        note: {
          kind: "limit",
          text: "The matching entries sit together per customer, yet everything between them is read too. So what if the scan went straight to that spot for each customer?",
        },
      },
      {
        keyword: "Skip scan",
        title: "Search again for each leading value",
        scene: "skip-scan",
        body: [
          "As of MySQL 8.0.13 the optimizer can use **skip scan**: with no condition on the first index column, it builds a range for each value of that column and scans each one. The query must meet conditions such as referencing one table and only columns in the index, and EXPLAIN shows Using index for skip scan in Extra. PostgreSQL added btree skip scan in version 18.",
          "This simulation follows the way the PostgreSQL 18 docs describe, using every condition in each search. In this simulation there is one search for each of the three customers, and only six entries are read. In the recorded run on 200 customers, MySQL 8.4.13 answered this query with a skip scan of 401 searches that read 200,000 entries, and read 1,000,000 with skip scan turned off. MySQL used only status = 2 for the ranges and filtered on created_at. The MySQL manual's example also builds each range from a value of the first key part and the condition on the second. PostgreSQL 18.7 showed Index Searches: 202 in EXPLAIN ANALYZE and read 934 buffers, against 3,835 on 17.12.",
        ],
        note: {
          kind: "cost",
          text: "The searches grow with the number of distinct values in the leading column. The PostgreSQL 18 docs say the approach is generally only taken when there are so few distinct values that most of the index can be skipped. In the recorded run with 50,000 customers, MySQL and PostgreSQL 18.7 both read the whole index instead, and a skip scan forced with a MySQL hint made 100,001 searches. So how do you check which columns actually narrowed the range?",
        },
      },
      {
        keyword: "key_len",
        title: "Measure it on MySQL 8.4 and PostgreSQL 17 and 18",
        scene: "run",
        body: [
          "This scene was recorded on mysql:8.4.13, postgres:17.12 and postgres:18 (18.7). The orders table got 1,000,000 rows (200 customers with 5,000 orders each, five statuses), and queries reading only indexed columns ran on an index on (customer_id, status, created_at). The **key_len** in MySQL's EXPLAIN is the length in bytes of the part of a composite key used. INT takes 4 bytes, TINYINT 1 and DATETIME 5, so key_len is 4 through customer_id, 5 through status and 10 through created_at. A column that can be NULL adds one byte.",
          "customer_id = 42 read 5,000 entries at key_len 4, adding status = 2 read 1,000 at 5, and adding the created_at range read 214 at 10. Key_len alone was not always enough. With status >= 2, key_len stayed 10 but 3,214 entries were read to keep 856, and the (customer_id, created_at, status) index read 1,069 entries at key_len 10 to keep 214. Entries read are Handler_read_next after FLUSH STATUS. On PostgreSQL 17.12 the same three queries read 5, 16 and 9 buffers.",
        ],
      },
    ],
  },
};
