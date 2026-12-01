import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/phantom-read.tsv
// DB 동작은 research/verify/phantom-read/results.tsv의 실제 실행 결과입니다 (postgres:17.12, mysql:8.4.13).
export const guide: PatternGuide = {
  origin:
    "ANSI SQL 표준이 격리 수준을 정의하며 쓴 세 현상 중 하나입니다. Berenson 등이 1995년 논문 「A Critique of ANSI SQL Isolation Levels」에서 P3 Phantom으로 정리했습니다. T1이 조건에 맞는 행들을 읽고, T2가 그 조건에 맞는 행을 만들어 커밋한 뒤, T1이 같은 조건으로 다시 읽으면 다른 집합을 얻습니다. 표준은 REPEATABLE READ까지 이를 허용하고 SERIALIZABLE에서만 금지합니다. 같은 논문은 스냅샷 격리에서는 다시 읽어도 옛 집합이 보여 이런 팬텀(A3)이 없지만, 조건으로 읽고 각자 새 행을 넣는 넓은 의미의 팬텀(P3)은 막지 못한다고 보였습니다.",
  whenToUse: [
    "한 트랜잭션에서 같은 조건으로 여러 번 조회합니다. 합계와 목록을 따로 조회하는 리포트, 범위를 나눠 읽는 배치가 해당합니다. 두 조회 사이에 들어온 행 때문에 합계와 목록이 맞지 않을 수 있습니다.",
    "범위를 읽은 뒤 같은 조건으로 고칩니다. 하루치 주문을 합산하고 같은 조건으로 정산 완료를 표시하는 배치가 대표적입니다. MySQL InnoDB REPEATABLE READ에서는 처음 SELECT가 못 본 주문도 UPDATE에 걸립니다.",
    "조건에 맞는 행이 없음을 확인하고 새 행을 넣습니다. 겹치는 예약 확인, 중복 신청 확인이 해당합니다. 잠글 행이 없어 쓰기 스큐로 이어집니다.",
    "InnoDB를 READ COMMITTED로 바꾸려 합니다. 이 수준은 갭 잠금을 대부분 쓰지 않아, REPEATABLE READ에서 FOR UPDATE가 막던 범위 삽입이 들어옵니다.",
  ],
  whenNotToUse: [
    "같은 행의 값이 바뀌면 반복 불가능한 읽기입니다. 팬텀은 조건에 맞는 행의 집합이 바뀌는 것이고, 반복 불가능한 읽기는 이미 읽은 행이 바뀌거나 사라지는 것입니다.",
    "조회를 한 번만 합니다. PostgreSQL READ COMMITTED의 SELECT는 시작 시점에 커밋된 데이터만 보고, InnoDB READ COMMITTED도 읽을 때마다 새 스냅샷을 씁니다. 문장 하나 안에서는 집합이 바뀌지 않습니다.",
    "매번 최신 행을 보는 것이 목적입니다. 대기열 폴링이나 진행 상황 조회는 새 행이 보여야 맞습니다.",
  ],
  tradeoffs: [
    "READ COMMITTED는 두 DB 모두 팬텀을 허용합니다. 실행 결과 PostgreSQL 17과 MySQL 8.4 InnoDB 모두 T1의 첫 조회는 주문 1, 2였고, T2가 주문 4를 넣고 커밋한 뒤 다시 조회하자 1, 2, 4가 나왔습니다. InnoDB READ COMMITTED에서는 첫 조회에 FOR UPDATE를 붙여도 T2의 INSERT가 기다리지 않았습니다.",
    "PostgreSQL REPEATABLE READ는 스냅샷으로 팬텀을 숨깁니다. 표준은 이 수준에서 팬텀을 허용하지만 PostgreSQL 문서는 허용하지 않는다고 표시합니다. 실행 결과 REPEATABLE READ와 SERIALIZABLE에서 일반 SELECT, FOR UPDATE, UPDATE 모두 주문 4를 보지 않았습니다. UPDATE는 2행만 정산 완료로 바꿨고 오류도 없었으므로, 주문 4는 다음 배치가 처리해야 합니다.",
    "InnoDB REPEATABLE READ에서 일반 SELECT만 스냅샷을 봅니다. 트랜잭션의 일반 SELECT는 첫 읽기 때 만든 스냅샷을 함께 씁니다. 잠금 읽기와 UPDATE, DELETE는 최신 커밋된 행을 봅니다. 실행 결과 일반 SELECT 뒤 FOR UPDATE는 1, 2, 4를 돌려줬고, 그다음 일반 SELECT는 다시 1, 2를 돌려줬습니다.",
    "InnoDB에서는 UPDATE가 SELECT에 안 보이던 행을 고칩니다. 실행 결과 일반 SELECT가 1, 2를 본 트랜잭션에서 같은 조건의 UPDATE가 3행을 바꿨고, 이후 일반 SELECT에 주문 4가 나타났습니다. 트랜잭션이 직접 고친 행은 그 트랜잭션에 보이기 때문입니다. 합산한 행만 고치려면 조건을 되풀이하지 말고 읽은 id로 UPDATE합니다.",
    "InnoDB는 next-key 잠금으로 범위 삽입을 막습니다. 실행 결과 REPEATABLE READ에서 첫 조회가 FOR UPDATE면 T2의 INSERT가 T1의 커밋까지 기다렸습니다. SERIALIZABLE은 autocommit이 꺼져 있으면 일반 SELECT를 FOR SHARE로 바꾸므로 네 방식 모두 기다렸습니다. 잠금은 훑은 인덱스 범위에만 걸려, 범위 밖 날짜의 INSERT는 기다리지 않았습니다. 기다리는 INSERT는 innodb_lock_wait_timeout(기본 50초) 뒤 ERROR 1205로 그 문장만 되돌려집니다.",
    "PostgreSQL에서는 FOR UPDATE가 범위를 지키지 않습니다. 실행 결과 어느 수준에서도 T2의 INSERT가 기다리지 않았습니다. 없는 행을 근거로 판단한다면 SERIALIZABLE과 재시도, 또는 제약 조건을 씁니다.",
  ],
  cases: [
    {
      title: "MySQL 문서: 일관 읽기와 DML (문서 예시)",
      scenario:
        "COUNT가 0을 돌려준 조건으로 UPDATE하자 10행이 바뀝니다. 다른 트랜잭션이 막 커밋한 행에 UPDATE가 적용되고, 이후 COUNT는 10을 돌려줍니다. 문서는 스냅샷이 SELECT에만 적용되고 DML에는 꼭 적용되지 않는다고 설명합니다.",
      sourceLabel: "MySQL 8.4 Reference Manual: Consistent Nonlocking Reads",
      sourceUrl: "https://dev.mysql.com/doc/refman/8.4/en/innodb-consistent-read.html",
    },
    {
      title: "MySQL 문서: next-key 잠금으로 팬텀 막기 (문서 예시)",
      scenario:
        "범위 잠금 읽기가 빈 구간까지 잠가 삽입을 막습니다. id가 90과 102인 테이블에서 SELECT * FROM child WHERE id > 100 FOR UPDATE를 실행하면, 다른 세션이 id 101을 넣지 못하도록 갭까지 잠급니다. 102 뒤의 구간도 잠급니다.",
      sourceLabel: "MySQL 8.4 Reference Manual: Phantom Rows",
      sourceUrl: "https://dev.mysql.com/doc/refman/8.4/en/innodb-next-key-locking.html",
    },
    {
      title: "Jepsen: MySQL 8.0.34의 REPEATABLE READ",
      scenario:
        "자기 UPDATE 뒤에 안 보이던 행이 나타났습니다. 2023년 Jepsen 분석은 MySQL 8.0.34 REPEATABLE READ에서, 다른 트랜잭션이 넣은 id = 0 행을 SELECT가 못 보다가 같은 id로 UPDATE한 뒤 다시 읽자 그 행이 보이는 것을 관찰했습니다. 키로 읽은 사례이고, 동시 삭제로 행이 사라지는 것은 관찰하지 못했다고 적었습니다. MySQL 문서의 '스냅샷은 DML에는 꼭 적용되지 않는다'는 설명을 인용했고, MySQL REPEATABLE READ가 일부 팬텀은 막는 것으로 보인다고 했습니다. 조건 읽기의 안전성 평가는 이후 과제로 남겼습니다.",
      sourceLabel: "Jepsen: MySQL 8.0.34",
      sourceUrl: "https://jepsen.io/analyses/mysql-8.0.34",
    },
    {
      title: "PostgreSQL 문서: 격리 수준 표 (문서 예시)",
      scenario:
        "PostgreSQL은 표준보다 강하게 구현합니다. 표준은 REPEATABLE READ에서 팬텀을 허용하지만 PostgreSQL 표는 이 칸을 Allowed, but not in PG로 표시합니다. 표준은 일어나면 안 되는 현상만 정하므로 더 강한 보장도 표준에 맞습니다.",
      sourceLabel: "PostgreSQL 17 Docs: Transaction Isolation",
      sourceUrl: "https://www.postgresql.org/docs/17/transaction-iso.html",
    },
  ],
  alternatives: [
    {
      name: "트랜잭션 격리 수준",
      slug: "isolation-levels",
      reason:
        "표준은 SERIALIZABLE에서만 팬텀을 금지합니다. PostgreSQL과 InnoDB는 REPEATABLE READ에서도 일반 조회의 팬텀을 막습니다.",
    },
    {
      name: "스냅샷 격리",
      slug: "snapshot-isolation",
      reason:
        "다시 읽어도 시작 시점의 집합을 봅니다. 대신 없는 행을 근거로 한 쓰기는 막지 못합니다.",
    },
    {
      name: "갭 락",
      slug: "gap-lock",
      reason: "InnoDB가 인덱스 레코드 사이 빈 구간을 잠가 새 행이 끼어들지 못하게 합니다.",
    },
    {
      name: "반복 불가능한 읽기",
      reason: "이미 읽은 행의 값이 바뀌면 반복 불가능한 읽기, 조건에 맞는 행이 늘면 팬텀입니다.",
    },
    {
      name: "쓰기 스큐",
      slug: "write-skew",
      reason: "아직 없는 행을 근거로 판단하고 넣으면 팬텀이 쓰기 스큐로 이어집니다.",
    },
  ],
};
