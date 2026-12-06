import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/covering-index.tsv
// DB 동작은 research/verify/covering-index/results.tsv의 실제 실행 결과입니다 (postgres:17.12, mysql:8.4.13).
// 표는 행 200,000개이고, 고객 2,000명의 주문 100건씩이 테이블 전체에 흩어져 있습니다.
export const guide: PatternGuide = {
  origin:
    "SQL Server 문서는 인덱스가 쿼리가 참조하는 열을 모두 담는 것을 쿼리를 커버한다(covering the query)고 부릅니다. PostgreSQL 11 릴리스 노트는 CREATE INDEX에 INCLUDE 절을 더해 커버링 인덱스를 만들 수 있게 했다고 적었습니다. MySQL은 이렇게 읽은 테이블을 EXPLAIN의 Extra에 Using index로 표시합니다.",
  whenToUse: [
    "자주 실행하는 쿼리가 몇 개 컬럼만 읽을 때. 찾는 컬럼에 읽는 컬럼까지 인덱스에 담으면 행마다 테이블을 읽지 않습니다. 실행 기록(MySQL 8.4.13)에서 고객 1명의 100행을 읽는 조회는 (customer_id) 인덱스로 버퍼 풀 페이지 요청 408번, (customer_id, amount) 인덱스로 11번이었습니다. 요청 수는 서버 전역 카운터를 조회 앞뒤로 읽은 차이라 자릿수 차이로 봅니다.",
    "찾은 행이 테이블 곳곳에 흩어져 있을 때. Use The Index, Luke!는 Index Only Scan의 이득이 읽는 행 수와 인덱스 클러스터링 정도에 달려 있다고 설명합니다. 행이 몇 블록에 모여 있으면 이득이 작습니다. 실행 기록(PostgreSQL 17.12)에서 흩어진 100행을 읽은 Bitmap Heap Scan은 힙 블록 100개를 읽었고, VACUUM한 INCLUDE 인덱스의 Index Only Scan은 버퍼 4개를 읽었습니다.",
    "PostgreSQL에서 대부분의 행이 잘 바뀌지 않는 테이블일 때. Index Only Scan은 visibility map에서 all-visible로 표시된 힙 페이지만 건너뜁니다. 문서는 힙 페이지 상당수의 비트가 켜져 있을 때만 이득이라고 설명합니다.",
  ],
  whenNotToUse: [
    "쓰기가 많아 VACUUM이 자주 뒤처지는 PostgreSQL 테이블일 때. 비트는 VACUUM만 켜고, 페이지를 바꾸는 작업은 무엇이든 그 비트를 끕니다. 실행 기록에서 VACUUM 전에는 플래너가 Index Only Scan 대신 Bitmap Heap Scan을 골랐고, enable_bitmapscan과 enable_seqscan을 꺼 강제한 Index Only Scan은 Heap Fetches 100이었습니다. VACUUM 뒤 플래너가 고른 Index Only Scan은 Heap Fetches 0, 200행을 UPDATE한 뒤 16이었습니다.",
    "읽는 컬럼이 넓을 때. PostgreSQL 문서는 키가 아닌 컬럼, 특히 넓은 컬럼을 더하는 데 보수적이어야 한다고 설명합니다. 인덱스 튜플이 최대 크기를 넘으면 INSERT가 실패하고, 테이블 데이터를 중복해 인덱스가 커집니다. INCLUDE 인덱스는 B-tree 중복 제거도 쓰지 못합니다. 실행 기록에서 고객마다 같은 키가 100개씩인 행 20만 개의 (customer_id) 인덱스는 169쪽, (customer_id) INCLUDE (amount)는 554쪽이었습니다. 이 차이는 amount 컬럼 크기만이 아니라 중복 제거를 쓸 수 있는지에도 달려 있어, 둘을 나눠 재지는 않았습니다.",
    "쿼리의 컬럼이 자주 바뀔 때. SELECT 목록이 아닌 WHERE 절에 컬럼 하나만 더해도 Index Only Scan이 깨지고 테이블 읽기가 돌아옵니다. Use The Index, Luke!는 짐작만으로 Index Only Scan용 인덱스를 만들지 말라고 하고, 인덱스는 메모리를 더 쓰고 UPDATE를 느리게 한다고 설명합니다.",
  ],
  cases: [
    {
      title: "Use The Index, Luke!: 매출 합계 쿼리 (책 예시)",
      scenario:
        "SUM 쿼리를 테이블 읽기 없이 인덱스만으로 답합니다. sales (subsidiary_id, eur_value) 인덱스가 SELECT SUM(eur_value) FROM sales WHERE subsidiary_id = ?를 덮어, Oracle 실행 계획에 테이블 접근 단계가 없습니다. 옵티마이저는 4만 행 넘게 집계할 것으로 예상했고, 행마다 다른 블록에 있으면 그만큼의 테이블 읽기를 피합니다. 같은 쿼리에 sale_date 조건을 더하자 테이블 접근이 돌아와 행이 더 적은데도 느려졌습니다.",
      sourceLabel: "Use The Index, Luke!: Index-Only Scan",
      sourceUrl: "https://use-the-index-luke.com/sql/clustering/index-only-scan-covering-index",
    },
    {
      title: "PostgreSQL 문서: INCLUDE로 만드는 커버링 인덱스 (문서 예시)",
      scenario:
        "검색 키에 없는 컬럼을 payload로 더해 Index Only Scan을 씁니다. SELECT y FROM tab WHERE x = 'key'를 자주 실행하면 CREATE INDEX tab_x_y ON tab(x) INCLUDE (y)로 힙을 읽지 않고 답할 수 있습니다. y는 검색 키가 아니라 인덱스가 다룰 수 있는 데이터 타입이 아니어도 됩니다.",
      sourceLabel: "PostgreSQL 17 Docs: Index-Only Scans and Covering Indexes",
      sourceUrl: "https://www.postgresql.org/docs/17/indexes-index-only-scans.html",
    },
    {
      title: "SQL Server 문서: included column (문서 예시)",
      scenario:
        "키는 작게 두고 나머지 열은 잎에만 담습니다. 검색에 쓰는 열만 키로 두고 쿼리를 덮는 다른 열은 키가 아닌 열로 두라고 권합니다. 키가 아닌 열은 인덱스 키 열 수(최대 32개)와 키 크기(최대 1,700바이트) 계산에 들어가지 않습니다. 대신 아주 넓은 인덱스는 갱신 비용이 테이블을 직접 읽는 비용보다 큰지 확인하라고 합니다.",
      sourceLabel: "Microsoft Learn: Create Indexes with Included Columns",
      sourceUrl:
        "https://learn.microsoft.com/en-us/sql/relational-databases/indexes/create-indexes-with-included-columns",
    },
    {
      title: "MySQL 문서: InnoDB 보조 인덱스와 MVCC (문서 예시)",
      scenario:
        "최근에 바뀐 보조 인덱스 레코드는 커버링으로 답하지 않습니다. InnoDB 보조 인덱스 레코드는 제자리에서 고치지 않고, 바뀌면 옛 레코드를 삭제 표시하고 새 레코드를 넣습니다. 레코드가 삭제 표시됐거나 더 새 트랜잭션이 그 페이지를 고쳤으면 InnoDB는 인덱스 값을 돌려주지 않고 클러스터드 인덱스에서 행을 찾습니다.",
      sourceLabel: "MySQL 8.4 Reference Manual: Multi-Versioning and Secondary Indexes",
      sourceUrl: "https://dev.mysql.com/doc/refman/8.4/en/innodb-multi-versioning.html",
    },
  ],
  alternatives: [
    {
      name: "B-트리 인덱스",
      slug: "b-tree-index",
      reason:
        "PostgreSQL B-tree는 언제나 Index Only Scan을 지원합니다. GIN처럼 항목에 원래 값의 일부만 담는 인덱스는 지원하지 않습니다.",
    },
    {
      name: "클러스터드 인덱스",
      slug: "clustered-index",
      reason:
        "InnoDB에서 행을 읽으려고 기본 키로 다시 찾는 단계가 커버링 인덱스로 건너뛰는 비용입니다. 기본 키는 보조 인덱스에 이미 들어 있습니다.",
    },
    {
      name: "다중 버전 동시성 제어",
      slug: "mvcc",
      reason:
        "PostgreSQL은 VACUUM이 페이지의 모든 행이 모든 트랜잭션에 보인다고 확인해야 그 페이지를 all-visible로 표시합니다. 그 전에는 Index Only Scan도 힙에서 행이 보이는지 확인합니다.",
    },
    {
      name: "복합 인덱스 컬럼 순서",
      slug: "composite-index-order",
      reason:
        "찾는 컬럼을 앞에, 읽기만 하는 컬럼을 뒤에 두면 복합 인덱스가 커버링 인덱스가 됩니다. MySQL에는 INCLUDE가 없어 이렇게 만듭니다.",
    },
    {
      name: "실행 계획",
      slug: "query-execution-plan",
      reason:
        "EXPLAIN의 Using index(MySQL)나 Index Only Scan과 Heap Fetches(PostgreSQL)로 커버링 여부를 확인합니다.",
    },
  ],
};
