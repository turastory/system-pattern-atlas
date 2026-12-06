import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/composite-index-order.tsv
// DB 동작은 research/verify/composite-index-order/results.tsv의 실제 실행 결과입니다
// (mysql:8.4.13, postgres:17.12, postgres:18 = 18.7). 표는 orders 1,000,000행이고 고객 200명이
// 주문 5,000건씩, 상태 5가지를 고르게 가집니다. 인덱스는 (customer_id, status, created_at)입니다.
export const guide: PatternGuide = {
  origin:
    "Use The Index, Luke!는 여러 컬럼으로 만든 인덱스를 concatenated index라 부르고, multi-column, composite, combined index라고도 한다고 적었습니다. 이 인덱스를 정의할 때 가장 중요한 고려 사항이 컬럼 순서라고 설명합니다. MySQL 문서는 인덱스의 왼쪽 접두사(leftmost prefix)만 행을 찾는 데 쓸 수 있다고 설명합니다.",
  whenToUse: [
    "여러 컬럼에 등호 조건을 함께 거는 조회가 잦을 때. 복합 인덱스는 첫 컬럼으로 정렬하고, 같은 값 안에서 다음 컬럼으로 정렬합니다. MySQL은 (col1, col2, col3) 인덱스를 (col1), (col1, col2), (col1, col2, col3) 조건에 쓸 수 있습니다. 실행 기록(MySQL 8.4.13)에서 customer_id만 주면 인덱스 항목 5,000개, status까지 주면 1,000개, created_at 범위까지 주면 214개를 읽었고, 읽은 항목이 모두 결과였습니다.",
    "등호 조건과 범위 조건이 한 쿼리에 섞일 때. 등호 컬럼을 앞에, 범위 컬럼을 뒤에 둡니다. Use The Index, Luke!의 경험칙은 등호 먼저, 그다음 범위입니다. 실행 기록에서 같은 쿼리가 (customer_id, created_at, status) 인덱스로는 항목 1,069개를 읽어 214개를 남겼고, (customer_id, status, created_at) 인덱스로는 214개만 읽었습니다.",
    "ORDER BY와 LIMIT으로 앞의 몇 행만 읽을 때. 등호로 고정한 컬럼 바로 뒤에 정렬 컬럼을 두면 인덱스 순서가 곧 정렬 순서입니다. PostgreSQL 문서는 ORDER BY와 맞는 인덱스가 있으면 나머지를 읽지 않고 첫 n행을 꺼낸다고 설명합니다. 실행 기록에서 customer_id = 42 AND status = 2 ORDER BY created_at DESC LIMIT 10은 MySQL과 PostgreSQL 모두 정렬 단계 없이 인덱스를 거꾸로 읽었습니다.",
  ],
  whenNotToUse: [
    "조회 대부분에 앞 컬럼 조건이 없을 때. 앞 컬럼 조건이 없으면 읽을 구간이 정해지지 않습니다. 인덱스를 아예 못 쓰는 것은 아니어서, 실행 기록에서 인덱스 컬럼만 읽는 status = 2 AND created_at >= ... 조회는 MySQL 8.4.13이 skip scan을, PostgreSQL 17.12가 인덱스 전체를 읽는 Index Only Scan을 썼습니다. 같은 조건의 SELECT *는 MySQL과 PostgreSQL 17.12 모두 테이블 전체를 읽었습니다. 이런 조회가 잦으면 그 컬럼을 앞에 둔 인덱스를 따로 둡니다.",
    "앞 컬럼의 서로 다른 값이 많은데 skip scan에 기대려 할 때. skip scan은 앞 컬럼 값마다 한 번씩 다시 찾습니다. PostgreSQL 18 문서는 앞 컬럼 값이 아주 적어 인덱스 대부분을 건너뛸 수 있을 때만 이 방식을 쓴다고 설명합니다. 실행 기록에서 고객이 50,000명이면 MySQL은 skip scan 대신 인덱스 항목 100만 개를 모두 읽었고, 힌트로 강제한 skip scan은 100,001번 찾았습니다. PostgreSQL 18.7도 skip scan 없이 인덱스 전체를 읽었습니다(Index Searches 1).",
    "쿼리마다 조건 컬럼 조합이 제각각일 때. 인덱스 하나는 한 가지 순서만 가집니다. PostgreSQL 문서는 다중 컬럼 인덱스를 아껴 쓰라고 하고, 컬럼이 셋을 넘는 인덱스는 테이블 사용이 아주 정형적이지 않으면 도움이 되기 어렵다고 설명합니다.",
  ],
  cases: [
    {
      title: "Use The Index, Luke!: 생년월일 범위와 자회사 ID (책 예시)",
      scenario:
        "범위 컬럼을 앞에 둔 인덱스에서는 등호 조건이 거르기만 합니다. DATE_OF_BIRTH 범위와 SUBSIDIARY_ID 등호를 함께 거는 쿼리에서, (DATE_OF_BIRTH, SUBSIDIARY_ID) 인덱스는 날짜 범위로만 구간을 정해 그림의 잎 5개를 모두 훑습니다. (SUBSIDIARY_ID, DATE_OF_BIRTH)로 바꾸면 두 조건이 모두 접근 조건이 되어 두 번째 잎에서 스캔이 끝납니다. 두 조건은 각각 13건에 맞아 선택도만으로는 이 차이를 설명하지 못합니다.",
      sourceLabel: "Use The Index, Luke!: Greater, Less and BETWEEN",
      sourceUrl:
        "https://use-the-index-luke.com/sql/where-clause/searching-for-ranges/greater-less-between-tuning-sql-access-filter-predicates",
    },
    {
      title: "Percona: 등호 컬럼을 범위 컬럼 앞에 (2009)",
      scenario:
        "WHERE a BETWEEN 10 AND 20 AND b = 5에는 (b, a)가 (a, b)보다 나쁘지 않습니다. (a, b)로는 (10, 5)부터 (20, 5)까지 훑으며 b가 5가 아닌 행도 처리하고, (b, a)로는 (5, 10)부터 (5, 20)까지 맞는 행만 읽습니다. 글은 선택도가 높은 컬럼을 앞에 두라는 기존 경험칙에, 컬럼의 선택도와 상관없이 등호 컬럼을 범위 컬럼 앞에 두라는 두 번째 경험칙을 더했습니다.",
      sourceLabel: "Percona Blog: A second rule of thumb for choosing column order in indexes",
      sourceUrl:
        "https://www.percona.com/blog/a_second_rule_of_thumb_for_choosing_column_order_in_indexes/",
    },
    {
      title: "MongoDB 문서: ESR 가이드라인 (문서 예시)",
      scenario:
        "MongoDB 복합 인덱스도 등호 필드를 먼저 둡니다. 메모리 정렬을 피하는 것이 중요하면 정렬 필드를 범위 필드 앞에 두고(ESR), 범위 조건이 아주 선택적이면 범위를 정렬 앞에 둡니다(ERS). directors 등호, runtime 범위, year 정렬인 쿼리에는 { directors: 1, year: 1, runtime: 1 } 인덱스를 권합니다.",
      sourceLabel: "MongoDB Manual: The ESR (Equality, Sort, Range) Guideline",
      sourceUrl: "https://www.mongodb.com/docs/manual/tutorial/equality-sort-range-guideline/",
    },
    {
      title: "MySQL 문서: 첫 컬럼 조건 없는 skip scan (문서 예시)",
      scenario:
        "PRIMARY KEY (f1, f2) 테이블에서 f1 조건 없이 WHERE f2 > 40을 읽습니다. 첫 컬럼 조건이 없어 범위 스캔을 쓸 수 없으므로, 옵티마이저는 f1의 값마다 f1 = 값 AND f2 > 40 범위를 만들어 따로 스캔합니다. 쿼리가 테이블 하나만, 인덱스 컬럼만 참조하는 등 조건을 채워야 하고, EXPLAIN의 Extra에 Using index for skip scan이 표시됩니다.",
      sourceLabel: "MySQL 8.4 Reference Manual: Range Optimization (Skip Scan)",
      sourceUrl: "https://dev.mysql.com/doc/refman/8.4/en/range-optimization.html",
    },
  ],
  alternatives: [
    {
      name: "커버링 인덱스",
      slug: "covering-index",
      reason:
        "조회 컬럼까지 복합 인덱스에 넣으면 테이블을 읽지 않습니다. 조건 컬럼은 앞에 두고 조회 컬럼을 뒤에 붙입니다. MySQL은 이를 EXPLAIN에 Using index로 표시하고, skip scan도 쿼리가 인덱스 컬럼만 참조해야 씁니다.",
    },
    {
      name: "B-트리 인덱스",
      slug: "b-tree-index",
      reason:
        "컬럼 순서 규칙은 B-tree가 키를 정렬해 두기 때문에 생깁니다. PostgreSQL 인덱스 중 정렬된 출력을 내는 것은 B-tree뿐입니다.",
    },
    {
      name: "키셋 페이지네이션",
      slug: "keyset-pagination",
      reason:
        "정렬 키와 같은 순서의 복합 인덱스가 필요합니다. 마지막으로 본 키 다음부터 인덱스 순서대로 이어 읽기 때문입니다. Shopify는 title로 정렬해 이어 읽으려면 title과 id에 인덱스가 있어야 한다고 적었습니다.",
    },
    {
      name: "실행 계획",
      slug: "query-execution-plan",
      reason:
        "MySQL EXPLAIN의 key_len은 쓴 키 부분을 보여 줍니다. 복합 키의 몇 번째 컬럼까지 썼는지 알 수 있습니다. 범위 뒤 컬럼도 key_len에 들어갈 수 있어, 실행 기록에서 key_len이 같은 10이어도 읽은 항목은 214개와 3,214개로 달랐습니다. EXPLAIN ANALYZE나 Handler_read_next로 읽은 양을 함께 봅니다.",
    },
  ],
};
