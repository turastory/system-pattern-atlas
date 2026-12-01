import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/deadlock.tsv
// DB 동작은 research/verify/deadlock/results.tsv와 verify-snippets.log의 실제 실행 결과입니다 (mysql:8.4.13, postgres:17.12).
export const guide: PatternGuide = {
  origin:
    "Coffman, Elphick, Shoshani가 1971년 Computing Surveys 논문 System Deadlocks에서 정리한 네 조건으로 설명합니다. 작업이 자원을 독점하고(상호 배제), 가진 자원을 쥔 채 더 기다리고(점유 대기), 자원을 빼앗을 수 없고(비선점), 각 작업이 다음 작업이 원하는 자원을 쥔 순환이 있으면(순환 대기) 교착입니다. 논문은 자원에 선형 순서를 정해 그 순서로만 요청하게 하면 순환 대기가 생기지 않는다는 Havender의 방법도 소개합니다. DB에서 잠금 순서를 고정하는 대책이 이 방법입니다.",
  whenToUse: [
    "한 트랜잭션이 여러 행을 차례로 잠급니다. 계좌 이체, 여러 상품의 재고 차감, 다건 UPDATE가 해당합니다. 두 트랜잭션이 다른 순서로 잠그면 서로가 가진 잠금을 기다립니다. 실행 결과 T1이 1, 2 순서로, T2가 2, 1 순서로 UPDATE하자 MySQL 8.4와 PostgreSQL 17 모두 한쪽이 교착 오류로 되돌려졌습니다.",
    "애플리케이션에 1213이나 40P01이 보입니다. MySQL은 ERROR 1213 (40001) Deadlock found when trying to get lock; try restarting transaction, PostgreSQL은 SQLSTATE 40P01 deadlock detected를 돌려줍니다. 트랜잭션을 처음부터 다시 실행하라는 뜻입니다.",
    "InnoDB에서 없는 행을 잠근 뒤 넣습니다. 같은 갭을 잡은 두 트랜잭션의 INSERT가 서로를 막습니다. 같은 순서로 실행해도 생기므로 잠금 순서로는 막지 못합니다.",
    "일괄 upsert나 다건 UPDATE를 동시에 돌립니다. 행을 잠그는 순서가 입력 순서를 따르는데, 정렬하지 않으면 실행마다 순서가 달라집니다.",
  ],
  whenNotToUse: [
    "한쪽이 기다리기만 하면 교착이 아니라 잠금 대기입니다. 순환이 없으면 먼저 잡은 쪽이 끝날 때까지 기다립니다. 실행 결과 두 트랜잭션이 같은 순서로 잠그자 T2가 오류 없이 약 7.5초 기다린 뒤 진행했습니다. InnoDB의 대기는 innodb_lock_wait_timeout(기본 50초) 뒤 ERROR 1205로 끝나고, PostgreSQL은 lock_timeout을 두지 않으면 교착이 아닌 한 계속 기다립니다.",
    "PostgreSQL SERIALIZABLE의 40001은 교착이 아닙니다. 직렬화 실패이고, SSI의 술어 잠금은 아무것도 막지 않아 교착을 만들지 않습니다. 둘 다 재시도해야 하지만 원인과 대책이 다릅니다. MySQL의 1213도 SQLSTATE는 40001이라, MySQL에서는 오류 번호로 구분합니다.",
    "DB가 모르는 잠금이 낀 순환은 1213으로 오지 않습니다. InnoDB는 innodb_table_locks = 1이고 autocommit = 0일 때만 LOCK TABLES의 표 잠금을 알고, 그 밖의 표 잠금이나 다른 스토리지 엔진의 잠금이 낀 교착은 감지하지 못합니다. 문서는 이때 innodb_lock_wait_timeout으로 풀라고 하므로, 오류는 1205 시간 초과로 나타납니다.",
  ],
  tradeoffs: [
    "InnoDB는 즉시 감지하고 작은 트랜잭션을 되돌리려 합니다. 문서상 크기는 넣고 고치고 지운 행 수입니다. 실행 결과 두 트랜잭션이 한 행씩 고쳤을 때는 순환을 만든 T2가 기다림 없이 8ms 만에 1213을 받았습니다. T2가 네 행을 고친 실행에서는 순환을 만든 T2 대신 한 행만 고친 T1이 되돌려졌습니다.",
    "PostgreSQL은 deadlock_timeout 뒤에 검사합니다. 기본값은 1초이고, 검사가 비싸서 기다리기 시작할 때마다 하지 않습니다. 실행 결과 T2가 기다린 지 약 1초 뒤 40P01을 받았습니다. 어느 쪽이 중단될지는 예측하기 어렵고 기대면 안 된다고 문서가 말합니다. 실행에서도 기록 실행은 T2, Go 검사는 T1이 중단돼 한쪽으로 정해지지 않았습니다.",
    "교착 오류 뒤에는 트랜잭션 전체를 다시 실행합니다. InnoDB는 트랜잭션 전체를 이미 되돌렸습니다. 실행 결과 T2가 다시 읽은 계좌 2는 자기 UPDATE 전 값인 100이었습니다. PostgreSQL은 ROLLBACK 전까지 다음 문장을 25P02로 거부했고, COMMIT은 오류 없이 ROLLBACK으로 끝났습니다. 읽기와 판단까지 다시 해야 하므로 실패한 문장만 다시 보내면 안 됩니다.",
    "InnoDB 감지를 끄면 시간 초과로만 풀립니다. innodb_deadlock_detect는 동시성이 높을 때 감지 비용을 줄이려고 끌 수 있습니다. 실행 결과 감지를 끄고 innodb_lock_wait_timeout을 2초로 둔 두 UPDATE가 모두 약 2초 뒤 1205를 받았습니다. 시간 초과는 그 문장만 되돌리므로, 오류를 무시하고 COMMIT하자 두 이체의 절반씩만 반영돼 합계가 500에서 480이 됐습니다.",
    "같은 순서로 잠그면 교착 대신 줄을 섭니다. PostgreSQL 문서는 일관된 잠금 순서를 가장 좋은 방어로 꼽고, MySQL 문서도 같은 순서로 하면 줄을 서고 교착하지 않는다고 합니다. 실행 결과 id 순으로 잠그는 이체 200건은 재시도 없이 끝났고, 호출 순서대로 잠그는 같은 이체는 재시도가 184번 필요했습니다. 그래도 InnoDB 갭 잠금 교착 같은 예외가 있으므로 재시도 코드는 남깁니다.",
  ],
  cases: [
    {
      title: "Shopify: 재고 예약의 잠금 순서 통일",
      scenario:
        "트랜잭션마다 두 테이블을 잠그는 순서가 달라 교착했습니다. 예약은 reserved_quantities에 INSERT한 뒤 reservation_units에서 DELETE했고, 확정은 reserved_quantities에서 DELETE했습니다. 예약이 항상 units 테이블을 먼저 DELETE하도록 순서를 맞춰 순환 대기를 없앴습니다.",
      sourceLabel: "Shopify Engineering: Scaling inventory reservations (2026)",
      sourceUrl: "https://shopify.engineering/scaling-inventory-reservations",
    },
    {
      title: "incident.io: 정렬하지 않은 일괄 upsert",
      scenario:
        "같은 코드의 일괄 upsert 두 개가 PostgreSQL에서 교착했습니다. 넣을 행을 map에 담았다가 slice로 바꾸면서 순서가 무작위가 됐고, 행 잠금을 서로 다른 순서로 잡았습니다. Postgres 로그에서 막은 프로세스와 쿼리를 찾았고, upsert 전에 행을 정렬해 해결했습니다.",
      sourceLabel: "incident.io Blog: Debugging deadlocks in Postgres (2025)",
      sourceUrl: "https://incident.io/blog/debugging-deadlocks-in-postgres",
    },
    {
      title: "PostgreSQL 문서: 두 계좌 이체 (문서 예시)",
      scenario:
        "두 이체가 계좌 11111과 22222를 반대 순서로 UPDATE해 교착합니다. 각 트랜잭션이 첫 행의 잠금을 쥔 채 상대의 행을 기다리고, PostgreSQL이 이를 감지해 한쪽을 중단합니다. 문서는 두 트랜잭션이 같은 순서로 UPDATE했다면 교착이 없었다고 설명합니다.",
      sourceLabel: "PostgreSQL 17 Docs: Explicit Locking, Deadlocks",
      sourceUrl: "https://www.postgresql.org/docs/17/explicit-locking.html#LOCKING-DEADLOCKS",
    },
    {
      title: "MySQL 문서: 같은 키를 넣는 세 세션 (문서 예시)",
      scenario:
        "같은 행을 넣는 INSERT만으로도 교착합니다. 세션 1이 키 1을 넣고 세션 2와 3이 같은 키를 넣으면, 둘은 중복 키 오류로 공유 잠금을 요청하며 기다립니다. 세션 1이 롤백하면 두 공유 잠금이 함께 승인되고, 둘 다 배타 잠금을 얻지 못해 교착이 됩니다.",
      sourceLabel: "MySQL 8.4 Reference Manual: Locks Set by Different SQL Statements in InnoDB",
      sourceUrl: "https://dev.mysql.com/doc/refman/8.4/en/innodb-locks-set.html",
    },
  ],
  alternatives: [
    {
      name: "재시도",
      slug: "retry",
      reason:
        "교착은 감지되면 한 트랜잭션이 되돌려지므로 재시도와 함께 씁니다. 두 트랜잭션이 다시 만나지 않도록 지터를 둔 백오프로 다시 실행합니다.",
    },
    {
      name: "비관적 잠금",
      slug: "pessimistic-locking",
      reason:
        "여러 행을 FOR UPDATE로 잠그면 교착의 조건이 생깁니다. 잠그는 순서를 id 순으로 고정하면 교착 대신 대기가 됩니다.",
    },
    {
      name: "갭 락",
      slug: "gap-lock",
      reason:
        "InnoDB에서 잠금 순서와 무관하게 교착을 만드는 원인입니다. 같은 갭을 잡은 두 트랜잭션이 각자 INSERT하면 생깁니다.",
    },
    {
      name: "2단계 잠금",
      reason:
        "잠금을 얻는 단계와 푸는 단계를 나누는 규칙입니다. 이 규칙은 교착을 막지 못해, 서로 다른 순서로 잠그는 트랜잭션끼리 교착이 생깁니다.",
    },
  ],
};
