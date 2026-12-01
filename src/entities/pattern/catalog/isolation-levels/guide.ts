import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/isolation-levels.tsv
// DB 동작은 research/verify/isolation-levels/results.tsv의 실제 실행 결과입니다 (postgres:17.12, mysql:8.4.13).
export const guide: PatternGuide = {
  origin:
    "ANSI SQL-92는 네 수준을 더티 리드(P1), 반복 불가능한 읽기(P2), 팬텀(P3)이 일어나도 되는지로 정의했습니다. Berenson 등은 1995년 「A Critique of ANSI SQL Isolation Levels」에서 이 영어 정의가 모호하다고 보였습니다. 글자대로 읽은 좁은 해석(A1~A3)은 직렬화되지 않는 실행을 허용하므로 넓은 해석(P1~P3)이 맞고, 더티 쓰기(P0)를 더한 P0~P3은 잠금 동작을 바꿔 쓴 것이라고 했습니다. 같은 논문은 더티 쓰기(P0), 갱신 손실(P4), 읽기 스큐(A5A), 쓰기 스큐(A5B)와 스냅샷 격리를 더했습니다. Adya는 1999년 박사 논문에서 수준을 트랜잭션 의존 그래프의 순환으로 다시 정의했습니다. PL-1은 G0, PL-2는 G1, PL-2.99는 G1과 G2-item, PL-3은 G1과 G2를 막으며, 잠금이 아닌 낙관적, 다중 버전 구현에도 쓸 수 있는 정의입니다.",
  whenToUse: [
    "기본 격리 수준 그대로 동시 요청이 같은 데이터를 읽고 씁니다. 기본값은 PostgreSQL이 READ COMMITTED, MySQL InnoDB가 REPEATABLE READ입니다. 어떤 현상이 남는지는 이 기본값에서 출발해 확인합니다.",
    "읽은 값으로 판단해 쓰는 트랜잭션이 있습니다. 재고 차감, 잔액 확인 후 출금, 당직 인원 확인처럼 읽기와 쓰기 사이에 다른 커밋이 끼면 갱신 손실이나 쓰기 스큐가 납니다. 수준은 이런 트랜잭션마다 정합니다.",
    "PostgreSQL과 MySQL을 함께 쓰거나 한쪽에서 다른 쪽으로 옮깁니다. 같은 REPEATABLE READ라도 갱신 손실을 막는지가 다릅니다. 이름이 아니라 아래 표의 동작을 기준으로 옮깁니다.",
  ],
  whenNotToUse: [
    "한 문장으로 끝나는 갱신입니다. UPDATE ... SET v = v + 1은 READ COMMITTED에서도 행 잠금을 기다린 뒤 최신 값에 더하므로 기본 수준으로 충분합니다. 오히려 PostgreSQL REPEATABLE READ에서는 실행 결과 같은 문장이 40001로 거부돼 재시도가 필요했습니다.",
    "복제본이나 여러 저장소에 걸친 일관성입니다. 격리 수준은 한 DB 안 트랜잭션끼리의 약속입니다. PostgreSQL SERIALIZABLE도 hot standby의 읽기는 보호하지 않습니다. 복제 지연과 실시간 순서는 선형화 가능성 같은 일관성 모델의 문제입니다.",
    "조건을 UNIQUE나 CHECK 제약으로 쓸 수 있습니다. PostgreSQL의 UNIQUE 검사는 트랜잭션의 스냅샷이 아니라 다른 행의 커밋 상태를 보고, 아직 커밋되지 않은 같은 키가 있으면 그 트랜잭션이 끝날 때까지 기다립니다. CHECK는 쓰는 행 하나만 검사합니다. 그래서 두 제약은 격리 수준과 관계없이 지켜집니다.",
  ],
  tradeoffs: [
    "같은 이름이 제품마다 다른 보장입니다. 실행 결과 REPEATABLE READ에서 같은 행을 읽고 고치면 PostgreSQL 17은 두 번째 쓰기를 40001 could not serialize access due to concurrent update로 되돌렸고, MySQL 8.4 InnoDB는 둘 다 커밋해 한 번의 증가가 사라졌습니다. SERIALIZABLE은 두 DB 모두 갱신 손실과 쓰기 스큐를 막았지만 방식이 다릅니다. PostgreSQL은 40001로 한쪽을 되돌렸고(쓰기 스큐는 SSI가 COMMIT에서 거부), InnoDB는 공유 잠금으로 기다리게 하거나 교착 상태로 되돌렸습니다.",
    "표준은 일어나면 안 되는 현상만 정합니다. 더 강한 보장은 표준 위반이 아닙니다. PostgreSQL은 READ UNCOMMITTED를 READ COMMITTED로 처리하고, REPEATABLE READ에서 팬텀도 막습니다. 표준 표에 없는 더티 쓰기는 실행 결과 두 DB의 네 수준 모두에서 두 번째 쓰기가 첫 트랜잭션의 커밋을 기다렸습니다. 반대로 갱신 손실과 쓰기 스큐는 표에 없어 REPEATABLE READ라는 이름만으로는 막힌다고 볼 수 없습니다.",
    "InnoDB에서 일반 SELECT와 쓰기는 다른 데이터를 봅니다. REPEATABLE READ의 일반 SELECT는 첫 읽기 때 만든 스냅샷을 읽지만, UPDATE, DELETE, 잠금 읽기는 최신 커밋 행에 작동합니다. 실행 결과 다른 트랜잭션이 행을 넣고 커밋한 뒤 일반 SELECT는 여전히 2행을, 같은 트랜잭션의 SELECT ... FOR SHARE는 3행을 돌려줬습니다. 같은 이력에서 PostgreSQL REPEATABLE READ의 FOR SHARE는 2행을 돌려줬습니다.",
    "수준을 올리면 오류나 잠금 대기가 늘어 재시도 코드가 필요합니다. PostgreSQL REPEATABLE READ와 SERIALIZABLE은 SQLSTATE 40001로 트랜잭션을 되돌리므로 처음부터 다시 실행해야 합니다. InnoDB SERIALIZABLE은 트랜잭션 안의 일반 SELECT도 공유 잠금으로 읽어, 실행 결과 다른 트랜잭션의 쓰기가 그 커밋까지 기다렸고 읽은 뒤 쓰는 두 트랜잭션은 ERROR 1213 (40001) 교착 상태로 한쪽이 되돌려졌습니다.",
    "기본값을 바꾸기보다 필요한 트랜잭션에만 수준을 지정합니다. MySQL의 SET TRANSACTION은 GLOBAL이나 SESSION 없이 쓰면 다음 트랜잭션 하나에만 적용됩니다. PostgreSQL은 첫 쿼리를 실행한 뒤에는 수준을 바꿀 수 없으므로 BEGIN ISOLATION LEVEL로 시작합니다. InnoDB 기본값을 READ COMMITTED로 내리면 잠금 읽기와 쓰기가 갭을 잠그지 않고 WHERE에 맞지 않는 행의 잠금을 바로 풀어 교착 상태가 줄지만, 팬텀이 생길 수 있고 바이너리 로그는 행 기반만 지원됩니다.",
  ],
  cases: [
    {
      title: "Hermitage: 데이터베이스별 격리 수준 테스트 (2014)",
      scenario:
        "같은 수준 이름이 실제로 어떤 현상을 막는지 제품마다 시험했습니다. Martin Kleppmann이 만든 테스트 모음으로, 두세 개의 연결에서 문장 순서를 정해 실행하며 G0부터 G2까지 확인합니다. PostgreSQL의 repeatable read는 스냅샷 격리로, MySQL InnoDB의 repeatable read는 갱신 손실(P4)을 막지 못하는 수준으로 분류했습니다.",
      sourceLabel: "GitHub: ept/hermitage",
      sourceUrl: "https://github.com/ept/hermitage",
    },
    {
      title: "Jepsen: MySQL 8.0.34 (2023)",
      scenario:
        "MySQL REPEATABLE READ가 막지 못하는 이상을 확인했습니다. G2-item, G-single(읽기 스큐), 갱신 손실이며, 건강한 단일 노드에서도 나타났고, Jepsen은 이 수준을 READ COMMITTED보다 조금 강한 정도로 봤습니다. 문서가 말하는 스냅샷과 실제 동작이 다르다는 점도 지적했습니다.",
      sourceLabel: "Jepsen: MySQL 8.0.34",
      sourceUrl: "https://jepsen.io/analyses/mysql-8.0.34",
    },
    {
      title: "CockroachDB 문서: READ COMMITTED (문서 예시)",
      scenario:
        "기본은 SERIALIZABLE이지만 READ COMMITTED도 제공합니다. 원래 DB에서 READ COMMITTED로 만든 애플리케이션을 SERIALIZABLE로 고치기 어려울 때 쓰라고 안내합니다. 같은 문서는 CockroachDB의 READ COMMITTED가 PostgreSQL의 READ COMMITTED보다 강하다고 밝힙니다.",
      sourceLabel: "CockroachDB Docs: Read Committed Transactions",
      sourceUrl: "https://www.cockroachlabs.com/docs/stable/read-committed",
    },
  ],
  alternatives: [
    {
      name: "스냅샷 격리",
      slug: "snapshot-isolation",
      reason:
        "ANSI 네 수준에 없는 수준입니다. PostgreSQL은 REPEATABLE READ라는 이름으로 제공하고, InnoDB REPEATABLE READ는 같은 행 쓰기 충돌을 검사하지 않아 스냅샷 격리가 아닙니다.",
    },
    {
      name: "갱신 손실",
      slug: "lost-update",
      reason:
        "두 제품의 REPEATABLE READ가 가장 크게 갈리는 현상입니다. PostgreSQL은 40001로 막고 InnoDB는 SERIALIZABLE이나 FOR UPDATE가 필요합니다.",
    },
    {
      name: "쓰기 스큐",
      slug: "write-skew",
      reason: "두 DB 모두 SERIALIZABLE에서만 막습니다. 실행 결과와 대처는 이 항목에 있습니다.",
    },
    {
      name: "팬텀 리드",
      slug: "phantom-read",
      reason:
        "ANSI는 SERIALIZABLE에서만 막으라고 정했습니다. PostgreSQL REPEATABLE READ는 막고, InnoDB REPEATABLE READ는 일반 SELECT만 막습니다.",
    },
    {
      name: "갭 락",
      slug: "gap-lock",
      reason:
        "InnoDB 잠금 읽기가 팬텀을 막는 방법입니다. REPEATABLE READ와 SERIALIZABLE에서 쓰이고, READ COMMITTED에서는 외래 키와 중복 키 검사에만 쓰입니다.",
    },
    {
      name: "다중 버전 동시성 제어",
      slug: "mvcc",
      reason:
        "두 DB가 일반 읽기를 구현하는 방식입니다. READ COMMITTED와 REPEATABLE READ의 일반 SELECT가 이 방식으로 읽습니다.",
    },
  ],
};
