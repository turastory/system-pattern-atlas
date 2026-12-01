import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/b-tree-index.tsv
// DB 동작은 research/verify/b-tree-index/results.tsv의 실제 실행 결과입니다 (postgres:17.12, mysql:8.4.13).
// 테이블은 orders 1,000,000행이고, 한 고객의 주문 100건이 테이블 전체에 흩어져 있습니다.
export const guide: PatternGuide = {
  origin:
    "Boeing Scientific Research Labs의 R. Bayer와 E. McCreight가 1972년 외부 저장 장치의 인덱스 구조로 제안하고 B-tree라고 불렀습니다. Comer는 1979년 「The Ubiquitous B-Tree」에서 B가 무엇의 약자인지 저자들이 설명한 적이 없다고 적었습니다. 같은 글은 모든 키를 잎에 두고 잎을 왼쪽에서 오른쪽으로 잇는 변형을 B+-tree로 정리했습니다. 찾기는 루트에서 잎까지 log_d n번 접근하고, 다음 키는 많아야 한 번 더 접근하면 됩니다. PostgreSQL btree도 잎이 테이블 행을, 내부 페이지가 다음 단계를 가리키는 이 구조이고, Lehman과 Yao의 동시성 알고리즘을 따라 페이지마다 high key와 양쪽 형제 링크를 둡니다. InnoDB 인덱스도 공간 인덱스를 빼면 B-tree입니다.",
  whenToUse: [
    "같은 컬럼으로 등호나 범위 조회를 자주 합니다. 한 번 찾는 데 트리 높이만큼의 페이지를 읽습니다. 실행 결과(PostgreSQL 17.12, MySQL 8.4.13) 100만 행의 PostgreSQL 기본 키 인덱스는 3단계였고 잎 2,733쪽, 내부 페이지 11쪽이었습니다. 인덱스 없이 customer_id = 4242를 찾으면 PostgreSQL은 13,334쪽을 모두 읽고 999,900행을 버렸고, InnoDB는 100만 행을 모두 읽었습니다(Handler_read_rnd_next 1,000,001). 인덱스를 만든 뒤 PostgreSQL은 인덱스 4쪽과 힙 100쪽을, InnoDB는 인덱스 항목 100개를 읽었습니다.",
    "정렬된 순서로 앞의 몇 행만 읽습니다. PostgreSQL 인덱스 중 정렬된 출력을 내는 것은 B-tree뿐이고, ORDER BY와 맞는 인덱스가 있으면 LIMIT n의 첫 n행을 나머지를 읽지 않고 돌려줍니다. 실행 결과 한 고객의 최근 주문 10건은 PostgreSQL에서 정렬 단계 없이 Index Scan Backward로 13쪽을 읽었고, InnoDB는 인덱스를 거꾸로 읽었습니다. 인덱스가 없는 amount로 정렬하면 두 DB 모두 테이블 전체를 읽고 정렬했습니다.",
    "여러 컬럼 조건을 한 인덱스로 받습니다. 복합 인덱스는 앞 컬럼부터 정렬돼 있어, 앞 컬럼의 등호와 그다음 컬럼의 범위로 읽을 구간을 좁힙니다. 실행 결과 (customer_id, created_at) 인덱스에서 customer_id = 4242 AND created_at >= ...는 인덱스 3쪽으로 57행을 찾았습니다. 필요한 컬럼이 모두 인덱스에 있으면 테이블을 읽지 않으며, PostgreSQL은 Index Only Scan(Heap Fetches: 0, 5쪽), InnoDB는 Covering index lookup으로 답했습니다.",
  ],
  whenNotToUse: [
    "조건이 인덱스의 앞 컬럼을 건너뜁니다. 앞 컬럼 조건이 없으면 B-tree는 읽을 구간을 정하지 못합니다. 실행 결과 (customer_id, created_at) 인덱스가 있어도 created_at 범위만 준 SELECT *는 PostgreSQL 17이 순차 스캔으로 13,334쪽을, InnoDB가 테이블 스캔으로 100만 행을 모두 읽었습니다. MySQL 8.0.13부터는 쿼리가 인덱스 컬럼만 참조하는 등 조건을 만족하면 skip scan으로 첫 컬럼의 값마다 범위 스캔을 합니다. 실행 결과 고객 10,000명인 테이블에서 인덱스 컬럼만 읽는 쿼리는 Covering index skip scan을 썼고 Handler_read_key가 20,001이었습니다. PostgreSQL은 18에서 btree skip scan을 더했습니다. 이런 조건이 잦으면 그 컬럼을 앞에 둔 인덱스를 따로 만듭니다.",
    "정렬 순서로 답할 수 없는 조건입니다. PostgreSQL B-tree는 <, <=, =, >=, >와 이를 조합한 BETWEEN, IN, 그리고 IS NULL과 앞이 고정된 LIKE 'foo%'에 쓰입니다. LIKE '%bar'는 쓰지 못합니다. PostgreSQL에서 배열 포함(@>)은 GIN, 2차원 기하 조회는 GiST를 쓰고, InnoDB의 공간 인덱스는 R-tree입니다.",
    "쓰기가 읽기보다 훨씬 많은 테이블에 인덱스를 늘립니다. 행을 넣을 때마다 모든 인덱스에 항목을 넣어야 합니다. 실행 결과 200,000행을 넣을 때 보조 인덱스 3개를 더하면 PostgreSQL WAL은 40.5MB에서 87.0MB로, InnoDB redo는 26.7MB에서 46.4MB로 늘었습니다. 이 한 번의 실행에서 걸린 시간도 PostgreSQL 165ms에서 644ms, InnoDB 342ms에서 2,251ms로 늘었지만, 시간은 실행마다 달라집니다.",
  ],
  tradeoffs: [
    "인덱스가 행을 가리키는 방식이 두 DB에서 다릅니다. PostgreSQL 인덱스는 힙 위치를, InnoDB 보조 인덱스는 기본 키를 가리킵니다. InnoDB 테이블은 기본 키 B-tree(클러스터드 인덱스) 자체이고, 보조 인덱스로 찾은 행은 기본 키로 한 번 더 찾습니다. 기본 키가 길면 보조 인덱스도 커집니다. PostgreSQL은 인덱스 항목이 힙 페이지를 직접 가리키지만, 행이 흩어져 있으면 행마다 다른 페이지를 읽습니다. 실행 결과 한 고객의 100행은 힙 100쪽을 읽었고, 연속된 id 100개는 인덱스와 힙을 합쳐 8쪽이었습니다.",
    "PostgreSQL은 HOT이 아닌 갱신마다 모든 인덱스에 새 항목을 넣습니다. 인덱스 컬럼 하나만 바꿔도 테이블의 모든 인덱스에 새 튜플이 생기고, 예외는 인덱스 컬럼을 바꾸지 않고 같은 페이지에 자리가 있는 HOT 갱신뿐입니다. B-tree는 이렇게 쌓인 버전을 bottom-up deletion으로 지워 페이지 분할을 미룹니다. InnoDB는 값이 바뀐 컬럼의 보조 인덱스만 고칩니다.",
    "무작위 순서로 들어오는 키는 페이지를 덜 채웁니다. 가장 큰 키를 넣어 오른쪽 끝 잎이 나뉠 때 PostgreSQL은 fillfactor(기본 90)만큼 채우고, 그 밖의 분할은 양쪽 빈 공간이 비슷하도록 나눕니다. InnoDB 문서는 클러스터드 인덱스에 순차 삽입하면 페이지가 약 15/16, 무작위 삽입이면 1/2에서 15/16 차 있다고 설명합니다. 실행 결과 같은 bigint 키 200,000개를 무작위 순서로 넣자 PostgreSQL 잎은 547쪽(밀도 90%)에서 651쪽(75.67%)으로, InnoDB 기본 키 잎은 1,191쪽에서 1,692쪽으로 늘었습니다.",
    "커버링 읽기도 MVCC 상태에 따라 테이블을 읽습니다. PostgreSQL Index Only Scan은 visibility map에서 all-visible로 표시된 페이지만 힙을 건너뛰므로, VACUUM이 늦으면 일반 인덱스 스캔과 같아집니다. InnoDB는 보조 인덱스 레코드가 delete-mark됐거나 더 새 트랜잭션이 그 페이지를 고쳤으면 커버링을 쓰지 않고 클러스터드 인덱스를 읽습니다.",
  ],
  cases: [
    {
      title: "Uber: PostgreSQL에서 MySQL로 (2016)",
      scenario:
        "인덱스가 행을 가리키는 방식의 차이가 이전 이유 중 하나였습니다. PostgreSQL 인덱스는 튜플의 물리 위치(ctid)를 담아 갱신으로 위치가 바뀌면 모든 인덱스를 고쳐야 했고, 보조 인덱스가 많은 테이블에서는 이 비효율이 크다고 적었습니다. InnoDB 보조 인덱스는 기본 키를 담아 바뀐 컬럼의 인덱스만 고칩니다. 대신 보조 인덱스로 찾으면 InnoDB는 인덱스 두 개를, PostgreSQL은 하나를 찾으므로 이 조회는 InnoDB가 조금 불리하다고 적었습니다.",
      sourceLabel: "Uber Engineering: Why Uber Engineering Switched from Postgres to MySQL",
      sourceUrl: "https://www.uber.com/blog/postgres-to-mysql-migration/",
    },
    {
      title: "Shopify: 상대 커서 페이지네이션 (2019)",
      scenario:
        "마지막으로 본 id 다음부터 읽어 깊은 페이지를 빠르게 했습니다. OFFSET은 앞의 행을 모두 읽고 버리므로, offset 100,000에서 2,221.60ms가 걸린 쿼리가 마지막 id 방식으로는 5.24ms였습니다. id가 아닌 title로 정렬하려면 title과 id에 인덱스가 있어야 하고, 없으면 페이지 번호 방식보다 느릴 수 있다고 적었습니다.",
      sourceLabel: "Shopify Engineering: Pagination with Relative Cursors",
      sourceUrl: "https://shopify.engineering/pagination-relative-cursors",
    },
    {
      title: "Percona: 무작위 UUID 기본 키 (2019)",
      scenario:
        "무작위 UUID 기본 키는 모든 잎 페이지에 삽입을 흩뜨립니다. InnoDB에서 순서 없는 삽입이 페이지 분할과 낮은 채움을 낳고, 테이블이 버퍼 풀보다 커지면 삽입이 빠르게 I/O 한계에 걸린다고 설명하고, 저장 형식과 대안별 삽입 속도를 벤치마크로 비교했습니다. 보조 인덱스마다 기본 키가 복사되는 점도 지적하고, binary(16) 저장, 앞부분이 시간 순인 값, 정수 키 매핑을 권했습니다.",
      sourceLabel: "Percona Blog: UUIDs are Popular, but Bad for Performance",
      sourceUrl:
        "https://www.percona.com/blog/uuids-are-popular-but-bad-for-performance-lets-discuss/",
    },
  ],
  alternatives: [
    {
      name: "키셋 페이지네이션",
      reason:
        "마지막 키 다음 위치를 인덱스에서 바로 찾아 이어 읽습니다. 정렬 키에 B-tree 인덱스가 있어야 합니다. OFFSET처럼 앞의 행을 읽고 버리지 않습니다.",
    },
    {
      name: "복합 인덱스 컬럼 순서",
      reason:
        "앞 컬럼 조건 없이 뒤 컬럼만으로는 범위를 좁히지 못합니다. 등호 조건 컬럼을 앞에, 범위와 정렬 컬럼을 뒤에 둡니다.",
    },
    {
      name: "커버링 인덱스",
      reason:
        "쿼리에 필요한 컬럼을 모두 인덱스에 넣어 테이블을 읽지 않습니다. PostgreSQL은 INCLUDE로 키가 아닌 컬럼을 더할 수 있습니다.",
    },
    {
      name: "클러스터드 인덱스",
      reason:
        "InnoDB는 행 전체를 기본 키 B-tree의 잎에 둡니다. PostgreSQL의 CLUSTER는 테이블을 인덱스 순서로 한 번 다시 쓸 뿐, 이후 바뀐 행은 그 순서를 따르지 않습니다.",
    },
    {
      name: "갭 락",
      slug: "gap-lock",
      reason:
        "InnoDB는 보통 스캔한 인덱스 레코드와 그 앞 간격을 잠급니다. 잠금 읽기와 UPDATE, DELETE가 그렇습니다. 맞는 인덱스가 없어 테이블 전체를 스캔하면 모든 행이 잠겨 다른 사용자의 INSERT가 막힙니다.",
    },
  ],
};
