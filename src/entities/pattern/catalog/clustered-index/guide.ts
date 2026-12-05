import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/clustered-index.tsv
// DB 동작은 research/verify/clustered-index/results.tsv의 실제 실행 결과입니다 (mysql:8.4.13, postgres:17.12).
// 표는 행 200,000개이고, 고객 2,000명의 주문 100건씩이 테이블 전체에 흩어져 있습니다.
export const guide: PatternGuide = {
  origin:
    "SQL Server 문서는 데이터 행을 키 값 순서로 정렬해 저장하는 인덱스를 클러스터드 인덱스라 부르고, 클러스터드 인덱스가 있는 테이블을 클러스터드 테이블, 없는 테이블의 정렬되지 않은 저장 구조를 힙이라 부릅니다. 행은 한 순서로만 저장될 수 있으므로 클러스터드 인덱스는 테이블마다 하나뿐입니다. MySQL InnoDB는 기본 키를 클러스터드 인덱스로 쓰고, PostgreSQL의 모든 인덱스는 힙과 따로 저장되는 보조 인덱스입니다.",
  whenToUse: [
    "기본 키 범위나 기본 키 순서로 자주 읽을 때. InnoDB 클러스터드 인덱스는 잎 페이지에 행 데이터를 두므로, 인덱스를 따라 내려가면 바로 행이 있는 페이지에 닿습니다. 실행 기록(MySQL 8.4.13)에서 id 5, 3, 1, 4, 2 순서로 넣은 행을 ORDER BY 없이 Table scan으로 읽자 InnoDB는 1, 2, 3, 4, 5 순서로, PostgreSQL 17.12는 넣은 순서로 돌려줬습니다.",
    "함께 읽는 행을 기본 키 앞자리로 묶을 때. 상점이나 고객처럼 한 번에 읽는 단위를 기본 키 앞 컬럼으로 두면, 그 행들이 클러스터드 인덱스의 이웃 잎에 모입니다. Shopify는 이 방법으로 orders 테이블의 자주 쓰는 조회를 빠르게 했습니다(사례 참고).",
    "MySQL InnoDB 테이블의 기본 키를 정할 때. InnoDB 테이블에는 늘 클러스터드 인덱스가 하나 있습니다. 기본 키가 없으면 모든 키 컬럼이 NOT NULL인 첫 UNIQUE 인덱스를, 그것도 없으면 6바이트 행 ID로 만든 숨은 GEN_CLUST_INDEX를 씁니다. 실행 기록의 information_schema.INNODB_INDEXES에서 앞의 둘은 TYPE 3(클러스터드), GEN_CLUST_INDEX는 TYPE 1이었습니다.",
  ],
  whenNotToUse: [
    "기본 키가 길거나 무작위 값일 때. InnoDB 보조 인덱스 레코드마다 기본 키가 들어가므로 긴 키는 모든 보조 인덱스를 키웁니다. 무작위 순서로 넣으면 페이지가 1/2에서 15/16 사이로 찹니다. 실행 기록에서 행 20만 개의 customer 인덱스 잎은 BIGINT 키에서 286쪽, CHAR(36) UUID 키에서 741쪽이었고, PRIMARY 잎은 오름차순으로 넣으면 1,853쪽, 뒤섞인 순서로 넣으면 2,255쪽이었습니다.",
    "보조 인덱스로 찾아 다른 컬럼을 읽는 조회가 대부분일 때. InnoDB는 보조 인덱스에서 찾은 기본 키로 클러스터드 인덱스를 행마다 다시 찾습니다. 실행 기록에서 고객 1명의 100행을 읽을 때 버퍼 풀 페이지 요청은 SELECT id(Using index)가 8번, SELECT amount가 408번이었습니다. 이 값은 서버 전역 카운터 Innodb_buffer_pool_read_requests를 조회 앞뒤로 읽은 차이라, 정확한 값보다 자릿수 차이로 봅니다. 자주 읽는 컬럼을 보조 인덱스에 넣으면 이 단계를 건너뜁니다.",
    "PostgreSQL 테이블에서 행 순서를 계속 유지하려 할 때. PostgreSQL 테이블은 힙이고 CLUSTER는 한 번만 정렬합니다. 실행 기록(PostgreSQL 17.12)에서 CLUSTER 뒤 1.0이던 customer_id의 correlation은 행 2만 개를 넣고 2만 개를 고친 뒤 0.674가 됐습니다. 다시 CLUSTER하는 동안 ACCESS EXCLUSIVE 잠금으로 읽기와 쓰기가 모두 막힙니다.",
  ],
  cases: [
    {
      title: "Shopify: orders 기본 키를 (shop_id, id)로 (2020)",
      scenario:
        "한 상점의 주문을 클러스터드 인덱스의 이웃 페이지로 모았습니다. DB 인스턴스마다 여러 상점의 행이 섞여 쌓이는데 조회는 대부분 한 상점의 행만 읽어, 중요한 조회 일부는 결과 행 하나에 페이지를 평균 0.9개 읽었습니다. 기본 키를 (shop_id, id)로 바꾸자 DB 용량을 가장 많이 쓰던 자주 실행되는 조회의 실행 시간이 5~6배 개선됐고, 가장 많이 조회하는 테이블의 조회당 버퍼 풀 읽기 중앙값이 1.8에서 1.2로 줄었습니다. 대신 INSERT는 약 10배 느려졌습니다. 글은 데이터 대부분이 넣는 것보다 훨씬 자주 조회되고 갱신되므로 대개 맞는 교환이라고 적었습니다.",
      sourceLabel: "Shopify Engineering: How to Introduce Composite Primary Keys in Rails",
      sourceUrl: "https://shopify.engineering/how-to-introduce-composite-primary-keys-in-rails",
    },
    {
      title: "PlanetScale: MySQL의 UUID 기본 키 (2024)",
      scenario:
        "무작위 UUID 기본 키가 InnoDB 페이지를 덜 채우고 보조 인덱스를 키운다고 설명했습니다. 기본 키가 무작위면 페이지 공간을 50%까지만 쓸 수 있고, 보조 인덱스가 행을 가리키려고 기본 키를 함께 저장한다고 적었습니다. CHAR(36) 대신 BINARY(16)에 저장하거나, UUIDv7처럼 시간순인 값을 쓰라고 권했습니다.",
      sourceLabel: "PlanetScale Blog: The Problem with Using a UUID Primary Key in MySQL",
      sourceUrl: "https://planetscale.com/blog/the-problem-with-using-a-uuid-primary-key-in-mysql",
    },
    {
      title: "SQL Server 문서: 클러스터드와 비클러스터드 인덱스 (문서 예시)",
      scenario:
        "비클러스터드 인덱스가 행을 가리키는 방법이 테이블 구조에 따라 달라집니다. 힙 테이블이면 행을 가리키는 포인터를, 클러스터드 테이블이면 클러스터드 인덱스 키를 담습니다. PRIMARY KEY 제약을 만들면 이미 클러스터드 인덱스가 있지 않은 한 클러스터드 인덱스가 생깁니다.",
      sourceLabel: "Microsoft Learn: Clustered and Nonclustered Indexes",
      sourceUrl:
        "https://learn.microsoft.com/en-us/sql/relational-databases/indexes/clustered-and-nonclustered-indexes-described",
    },
    {
      title: "PostgreSQL 문서: CLUSTER (문서 예시)",
      scenario:
        "자주 함께 읽는 행을 인덱스 순서로 한 번 모읍니다. 인덱스 값 범위나 여러 행이 맞는 한 값을 읽을 때, 첫 행의 페이지에 나머지 행도 있을 가능성이 커 디스크 접근이 줄어든다고 설명합니다. 이후 바뀌는 행은 다시 모이지 않으므로 주기적으로 다시 CLUSTER하고, fillfactor를 100% 아래로 두면 순서를 지키는 데 도움이 됩니다.",
      sourceLabel: "PostgreSQL 17 Docs: CLUSTER",
      sourceUrl: "https://www.postgresql.org/docs/17/sql-cluster.html",
    },
  ],
  alternatives: [
    {
      name: "B-트리 인덱스",
      slug: "b-tree-index",
      reason:
        "클러스터드 인덱스도 B-tree입니다. 잎에 행 위치 대신 행 데이터를 둔다는 점만 다릅니다.",
    },
    {
      name: "커버링 인덱스",
      slug: "covering-index",
      reason:
        "보조 인덱스에 조회 컬럼을 모두 넣어 기본 키로 다시 찾지 않습니다. InnoDB 보조 인덱스에는 기본 키가 이미 들어 있어, 기본 키만 읽는 조회는 따로 넣지 않아도 됩니다.",
    },
    {
      name: "시간순 ID",
      slug: "time-ordered-id",
      reason:
        "앞자리가 늘어나는 키를 노드끼리 묻지 않고 만듭니다. 무작위 UUID 대신 쓰면 새 행이 클러스터드 인덱스 끝에 붙습니다.",
    },
    {
      name: "복합 인덱스 컬럼 순서",
      slug: "composite-index-order",
      reason:
        "기본 키를 여러 컬럼으로 둘 때 앞 컬럼이 행을 묶는 단위가 됩니다. 등호로 찾는 컬럼을 앞에 둡니다.",
    },
  ],
};
