import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/query-execution-plan.tsv
// 수치는 research/verify/query-execution-plan에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12와 mysql:8.4.13 기본 설정, 호스트의 Node 24 클라이언트, orders 100만 행).
export const guide: PatternGuide = {
  whenToUse: [
    "느린 쿼리가 어느 노드에서 행을 버리는지 찾을 때. EXPLAIN ANALYZE는 노드마다 실제 행 수와 시간을 예상 옆에 보여 주고, 필터가 버린 행은 Rows Removed by Filter로 나옵니다. 기록한 로컬 실행에서 인덱스 없는 조회는 프로세스 3개가 평균 333,300행씩 버리고 100행을 돌려주는 데 14ms가 걸렸습니다.",
    "만든 인덱스가 실제로 쓰이는지 확인할 때. PostgreSQL 문서는 인덱스 사용을 EXPLAIN으로 살피고, 그 전에 언제나 ANALYZE부터 실행하라고 합니다. 기록한 로컬 실행에서 인덱스를 만들자 같은 조회가 Bitmap Heap Scan으로 바뀌어 버퍼 17,242개가 103개로 줄었습니다.",
    "어제까지 빠르던 쿼리가 갑자기 느려졌을 때. 예상 행과 실제 행이 크게 다른 노드가 통계와 데이터가 어긋났다는 단서입니다. 기록한 로컬 실행에서 오래된 통계로 예상 1행, 실제 100,000행인 Nested Loop가 나왔고, ANALYZE 뒤 Hash Join으로 바뀌어 50ms가 18ms가 됐습니다.",
  ],
  whenNotToUse: [
    "쿼리 하나는 빠른데 많이 실행될 때. 계획은 쿼리 한 번의 비용만 보여 줍니다. 같은 모양의 쿼리가 몇 번 실행됐는지는 pg_stat_statements의 calls로 셉니다.",
    "운영 DB의 쓰기 쿼리에 EXPLAIN ANALYZE를 그대로 실행할 때. EXPLAIN ANALYZE는 쿼리를 정말 실행하므로 부수 효과도 그대로 일어납니다. PostgreSQL 문서는 BEGIN과 ROLLBACK으로 감싸라고 합니다. 기록한 로컬 실행에서 트랜잭션 안의 DELETE는 고객 한 명의 주문 100행을 지웠고, ROLLBACK 뒤 되돌아왔습니다.",
    "작은 개발 데이터의 계획으로 운영 계획을 판단할 때. PostgreSQL 문서는 실제 데이터로 실험하라고 하고, 아주 작은 테스트 데이터는 특히 치명적이라고 설명합니다. 기록한 로컬 실행에서 같은 쿼리 모양도 status 값만 바꾸자 Index Scan과 Seq Scan으로 갈렸습니다.",
  ],
  cases: [
    {
      title: "GitLab: Database Lab에서 계획 보기",
      scenario:
        "운영 DB의 복제본에서 계획을 봅니다. GitLab 팀원은 운영 DB 복제본을 주는 Database Lab Engine에서 EXPLAIN (ANALYZE, BUFFERS)를 실행합니다. GitLab 문서는 이 복제본이 운영과 구조가 같은 계획을 보장하지만, 캐시 상태와 I/O 속도 차이로 시간은 다를 수 있다고 적습니다. 계획을 비교할 때는 시간만 보지 말고 사용한 버퍼 수(read, hit)를 봅니다. 데이터를 바꾸는 문장은 롤백되는 트랜잭션 안에서 실행합니다.",
      sourceLabel: "GitLab Docs: Understanding EXPLAIN plans",
      sourceUrl: "https://docs.gitlab.com/development/database/understanding_explain_plans/",
    },
    {
      title: "PostgreSQL auto_explain (문서 예시)",
      scenario:
        "느린 문장의 계획을 EXPLAIN을 직접 치지 않고 로그로 받습니다. auto_explain.log_min_duration 이상 걸린 문장의 계획이 남습니다. log_analyze를 켜면 로그에 남지 않을 문장까지 모든 문장의 노드 시간을 재서 성능에 매우 나쁠 수 있고, log_timing을 끄면 그 부담이 줄어듭니다.",
      sourceLabel: "PostgreSQL 17 Docs: auto_explain",
      sourceUrl: "https://www.postgresql.org/docs/17/auto-explain.html",
    },
    {
      title: "PostgreSQL 문서: 인덱스 사용 확인 (문서 예시)",
      scenario:
        "인덱스가 쓰이지 않는 이유를 계획으로 좁힙니다. 먼저 ANALYZE로 통계를 모으고 EXPLAIN ANALYZE를 봅니다. 테스트에서는 enable_seqscan과 enable_nestloop를 꺼 다른 계획을 강제할 수 있고, 그래도 순차 스캔이면 조건이 인덱스와 맞지 않는 등 더 근본적인 원인이 있습니다.",
      sourceLabel: "PostgreSQL 17 Docs: Examining Index Usage",
      sourceUrl: "https://www.postgresql.org/docs/17/indexes-examine.html",
    },
    {
      title: "MySQL 8.4 EXPLAIN ANALYZE (문서 예시)",
      scenario:
        "문장을 실행하고 이터레이터마다 예상과 실제를 나란히 봅니다. 예상 비용과 예상 행 수, 첫 행까지의 시간, 실행 시간, 반환 행 수, 반복 횟수가 나옵니다. 출력은 언제나 TREE 형식이고, SELECT와 다중 테이블 UPDATE, DELETE, TABLE 문에 쓸 수 있습니다.",
      sourceLabel: "MySQL 8.4 Reference Manual: EXPLAIN Statement",
      sourceUrl: "https://dev.mysql.com/doc/refman/8.4/en/explain.html",
    },
  ],
  alternatives: [
    {
      name: "커버링 인덱스",
      slug: "covering-index",
      reason:
        "EXPLAIN으로 커버링 여부를 확인합니다. MySQL은 Extra의 Using index로, PostgreSQL은 Index Only Scan과 Heap Fetches로 봅니다. 기록한 로컬 실행에서 VACUUM한 테이블의 Index Only Scan은 Heap Fetches 0, 버퍼 4개였습니다.",
    },
    {
      name: "복합 인덱스 컬럼 순서",
      slug: "composite-index-order",
      reason:
        "key_len으로 복합 키를 몇 부분 썼는지 봅니다. MySQL EXPLAIN의 key_len은 옵티마이저가 쓴 키의 길이입니다. 읽은 행 수는 EXPLAIN ANALYZE의 실제 행 수로 함께 확인합니다.",
    },
    {
      name: "N+1 쿼리",
      slug: "n-plus-one",
      reason:
        "계획 하나로는 보이지 않는 문제입니다. 쿼리 하나는 빠르고 실행 횟수가 많아, pg_stat_statements의 calls로 찾습니다.",
    },
    {
      name: "키셋 페이지네이션",
      slug: "keyset-pagination",
      reason:
        "OFFSET이 버리는 행이 EXPLAIN ANALYZE에 드러납니다. 실제 행 수에 건너뛴 행까지 잡힙니다. 기록한 로컬 실행에서 OFFSET 500,000의 Index Scan은 500,020행을 읽었고, 같은 페이지의 키셋 조회는 20행을 읽었습니다.",
    },
    {
      name: "테이블 파티셔닝",
      slug: "table-partitioning",
      reason:
        "EXPLAIN으로 필요한 파티션만 읽는지 확인합니다. PostgreSQL에서 초기화 단계에 제외된 파티션 수는 EXPLAIN의 Subplans Removed로, 실행 중 제외는 EXPLAIN ANALYZE의 loops와 (never executed)로 봅니다.",
    },
  ],
};
