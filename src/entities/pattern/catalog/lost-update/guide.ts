import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/lost-update.tsv
// DB 동작은 research/verify/lost-update/results.tsv의 실제 실행 결과입니다 (postgres:17.12, mysql:8.4.13).
export const guide: PatternGuide = {
  origin:
    "Berenson 등이 1995년 논문 「A Critique of ANSI SQL Isolation Levels」에서 P4 Lost Update로 정의했습니다. T1이 x를 읽고, T2가 x를 고친 뒤, T1이 처음 읽은 값으로 x를 고쳐 커밋하면 T2의 변경이 사라집니다. 같은 논문은 이 현상이 READ COMMITTED에서 가능하고, 스냅샷 격리의 first-committer-wins 규칙이 막는다고 보였습니다.",
  whenToUse: [
    "값을 읽고 애플리케이션에서 계산해 다시 씁니다. 재고 차감, 포인트 적립, 카운터 증가, JSON 컬럼 일부 수정이 해당합니다. ORM으로 엔티티를 읽고 필드를 바꿔 저장하는 코드도 같은 순서입니다.",
    "MySQL InnoDB 기본 수준에서 이 순서로 씁니다. InnoDB 기본값은 REPEATABLE READ이고, 실행 결과 MySQL 8.4의 이 수준은 갱신 손실을 감지하지 않았습니다.",
    "같은 행을 여러 요청이 거의 동시에 고칩니다. 인기 상품의 재고, 공유 카운터, 여러 사람이 편집하는 문서가 대표적입니다.",
    "읽기와 쓰기가 다른 요청에 있습니다. 화면에 띄운 값을 사용자가 고쳐 저장하는 경우입니다. 두 요청 사이에 트랜잭션을 열어 둘 수 없으므로 버전 컬럼으로 확인합니다.",
  ],
  whenNotToUse: [
    "서로 다른 행을 고치면 쓰기 스큐입니다. 같은 행 충돌이 없어 PostgreSQL REPEATABLE READ도 막지 못합니다.",
    "나중 쓰기가 이겨도 되는 값입니다. 마지막 접속 시각처럼 새 값이 옛 값을 덮는 것이 의도인 경우입니다.",
    "읽지 않고 SQL 한 문장으로 고칩니다. UPDATE ... SET value = value + 1은 애플리케이션 계산이 없어 이 순서가 생기지 않습니다. PostgreSQL REPEATABLE READ 이상에서는 이 문장도 40001로 실패할 수 있습니다.",
  ],
  tradeoffs: [
    "READ COMMITTED와 InnoDB REPEATABLE READ는 막지 못합니다. 실행 결과 PostgreSQL 17의 READ COMMITTED와 MySQL 8.4 InnoDB의 READ COMMITTED, REPEATABLE READ에서 두 트랜잭션이 0을 읽었습니다. T2의 UPDATE는 T1의 행 잠금을 기다린 뒤 1을 썼고, 둘 다 커밋해 카운터가 2가 아니라 1이 됐습니다. MySQL 문서에 따르면 InnoDB의 스냅샷은 트랜잭션 안의 SELECT에 적용되고 DML에는 꼭 적용되지 않습니다. UPDATE는 다른 트랜잭션이 막 커밋한 행을 고칠 수 있으므로, 읽은 뒤 바뀌었는지 확인하지 않습니다.",
    "PostgreSQL REPEATABLE READ는 막지만 재시도가 필요합니다. 실행 결과 T2의 UPDATE가 T1의 커밋까지 기다린 뒤 SQLSTATE 40001, could not serialize access due to concurrent update로 실패했습니다. value = value + 1, FOR UPDATE, 버전 비교도 이 수준과 SERIALIZABLE에서는 같은 오류가 났습니다. 애플리케이션은 트랜잭션 전체를 처음부터 다시 실행해야 합니다.",
    "원자적 UPDATE가 가장 단순합니다. 실행 결과 SET value = value + 1은 두 DB의 READ COMMITTED와 InnoDB REPEATABLE READ에서 T2가 T1의 커밋을 기다린 뒤 1에 더해 2가 됐습니다. 새 값을 SQL 식으로 쓸 수 있을 때만 됩니다. 재고가 0 아래로 내려가면 안 되는 조건은 WHERE stock >= 1처럼 문장에 넣고, 바뀐 행 수로 성공을 판단합니다.",
    "애플리케이션 계산이 필요하면 SELECT ... FOR UPDATE를 씁니다. 실행 결과 PostgreSQL READ COMMITTED와 InnoDB 세 수준에서 T2의 FOR UPDATE가 T1의 커밋까지 기다린 뒤 1을 읽어 2를 썼습니다. 잠금은 커밋까지 유지되므로 트랜잭션 안에서 외부 호출을 하지 않습니다. 대기를 제한하려면 PostgreSQL은 lock_timeout(55P03), InnoDB는 innodb_lock_wait_timeout을 씁니다.",
    "버전 컬럼은 잠그지 않고 충돌을 알려 줍니다. 실행 결과 PostgreSQL READ COMMITTED와 InnoDB READ COMMITTED, REPEATABLE READ에서 T2의 UPDATE ... WHERE version = 0이 0행을 바꿨습니다. 오류가 나지 않으므로 바뀐 행 수를 반드시 확인하고, 0이면 다시 읽어 재시도하거나 사용자에게 알립니다. 읽기와 쓰기가 다른 요청에 있어도 됩니다.",
    "InnoDB SERIALIZABLE은 둘 다 먼저 읽으면 교착 상태로 막습니다. autocommit이 꺼져 있으면 일반 SELECT가 SELECT ... FOR SHARE로 바뀌기 때문입니다. 실행 결과 MySQL 8.4에서 두 트랜잭션이 일반 SELECT로 공유 잠금을 잡았고, T1의 UPDATE가 T2를 기다리는 동안 T2의 UPDATE가 ERROR 1213 (40001) Deadlock found when trying to get lock으로 되돌려졌습니다. 이 실행에서는 앞에 일반 SELECT가 있었으므로 value = value + 1과 버전 비교도 같았고, SELECT ... FOR UPDATE로 읽은 실행은 T2가 기다린 뒤 2를 썼습니다. MySQL 문서도 두 사용자가 카운터를 FOR SHARE로 동시에 읽으면 교착 상태가 난다며 FOR UPDATE를 권합니다.",
  ],
  cases: [
    {
      title: "Jepsen: MySQL 8.0.34의 REPEATABLE READ",
      scenario:
        "MySQL REPEATABLE READ에서 갱신 손실을 찾았습니다. 2023년 Jepsen 분석은 한 번의 실행에서 갱신 손실 198건을 찾고, 이 수준이 스냅샷 격리를 만족하지 않는다고 결론 냈습니다. SERIALIZABLE이나 SELECT ... FOR UPDATE를 쓰고, 읽고 고쳐 쓰는 ORM 코드를 조심하라고 권했습니다.",
      sourceLabel: "Jepsen: MySQL 8.0.34",
      sourceUrl: "https://jepsen.io/analyses/mysql-8.0.34",
    },
    {
      title: "MariaDB: innodb_snapshot_isolation",
      scenario:
        "MariaDB는 InnoDB에 갱신 손실 감지를 넣었습니다. innodb_snapshot_isolation을 켜면 REPEATABLE READ 트랜잭션이 자기 읽기 뷰에 없는 행 버전을 잠그려 할 때 오류를 내고 되돌립니다. MariaDB 10.6.18, 10.11.8, 11.4.2 등에 들어갔고 MariaDB 11.6.2부터 기본값이 ON입니다. MySQL 8.4 문서의 InnoDB 변수 목록에는 이 변수가 없고, mysql:8.4.13에서 SHOW VARIABLES로 찾으면 0행이었습니다.",
      sourceLabel: "MariaDB Docs: InnoDB System Variables",
      sourceUrl:
        "https://mariadb.com/docs/server/server-usage/storage-engines/innodb/innodb-system-variables",
    },
    {
      title: "Hermitage: 격리 수준별 갱신 손실 (테스트 모음)",
      scenario:
        "같은 테스트로 DB마다 갱신 손실을 막는지 표시합니다. P4(Lost Update) 열에서 PostgreSQL은 REPEATABLE READ부터 막고, MySQL InnoDB는 SERIALIZABLE에서만 막습니다.",
      sourceLabel: "GitHub: ept/hermitage",
      sourceUrl: "https://github.com/ept/hermitage",
    },
    {
      title: "Ruby on Rails: lock_version (문서 예시)",
      scenario:
        "ORM이 버전 컬럼으로 덮어쓰기를 거부합니다. 테이블에 lock_version 컬럼이 있으면 Active Record가 저장할 때마다 올리고, 그사이 다른 쪽이 저장했으면 ActiveRecord::StaleObjectError를 냅니다.",
      sourceLabel: "Rails API: ActiveRecord::Locking::Optimistic",
      sourceUrl: "https://api.rubyonrails.org/classes/ActiveRecord/Locking/Optimistic.html",
    },
  ],
  alternatives: [
    {
      name: "트랜잭션 격리 수준",
      slug: "isolation-levels",
      reason:
        "같은 수준 이름도 DB마다 다릅니다. PostgreSQL은 REPEATABLE READ부터, InnoDB는 SERIALIZABLE에서만 막습니다.",
    },
    {
      name: "스냅샷 격리",
      slug: "snapshot-isolation",
      reason:
        "같은 행을 먼저 커밋한 쪽이 이깁니다. PostgreSQL REPEATABLE READ가 이 규칙이고, InnoDB REPEATABLE READ에는 이 검사가 없습니다.",
    },
    {
      name: "낙관적 잠금",
      slug: "optimistic-locking",
      reason:
        "버전이 바뀌었으면 쓰기를 실패시킵니다. 잠금 대기가 없고 요청을 넘나드는 수정에도 씁니다.",
    },
    {
      name: "비관적 잠금",
      slug: "pessimistic-locking",
      reason:
        "SELECT ... FOR UPDATE로 읽는 순간 잠급니다. 두 번째 요청은 기다렸다가 새 값을 읽습니다.",
    },
    {
      name: "쓰기 스큐",
      slug: "write-skew",
      reason: "같은 행을 고치면 갱신 손실이고, 다른 행을 고치면 쓰기 스큐입니다.",
    },
  ],
};
