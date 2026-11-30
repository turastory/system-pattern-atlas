import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/write-skew.tsv
// DB 동작은 research/verify/write-skew/results.tsv의 실제 실행 결과입니다 (postgres:17.12, mysql:8.4.13).
export const guide: PatternGuide = {
  origin:
    "Berenson 등이 1995년 논문 「A Critique of ANSI SQL Isolation Levels」에서 A5B Write Skew라는 이름을 붙였습니다. T1이 x와 y를 읽고, T2가 x와 y를 읽은 뒤 x를 쓰고 커밋하고, 그다음 T1이 y를 쓰면 x와 y 사이의 제약이 깨질 수 있다는 정의입니다. 같은 논문은 스냅샷 격리가 이 현상을 허용한다고 보였습니다. Hermitage 테스트 모음은 같은 현상을 키로 고른 행을 읽는 G2-item과 조건으로 고른 행을 읽는 G2로 나눕니다. 당직 의사 예시는 Martin Kleppmann이 『Designing Data-Intensive Applications』에서 쓰기 스큐를 설명할 때 쓴 예시입니다.",
  whenToUse: [
    "여러 행을 읽어 조건을 확인한 뒤 그 결과로 다른 행을 고치거나 새 행을 넣을 때. 예: 당직 의사가 2명 이상이면 한 명이 빠진다, 같은 시간대 예약이 없으면 예약을 넣는다, 잔액 합계가 충분하면 한 계좌에서 뺀다",
    "PostgreSQL이나 MySQL InnoDB를 기본 격리 수준(PostgreSQL READ COMMITTED, InnoDB REPEATABLE READ)으로 쓰면서 이런 확인을 애플리케이션 코드에서 할 때. 두 DB 모두 이 수준에서 일반 SELECT로는 막지 못합니다",
    "동시 요청 두 개가 거의 같은 시각에 같은 확인을 통과하는 일이 실제로 일어날 수 있을 때. 버튼 두 번 누르기, 재시도, 여러 서버 인스턴스가 원인이 됩니다",
  ],
  whenNotToUse: [
    "두 트랜잭션이 같은 행을 읽고 같은 행을 고치는 경우는 갱신 손실입니다. PostgreSQL REPEATABLE READ는 그 경우를 직렬화 오류로 막지만, 서로 다른 행을 고치는 쓰기 스큐는 막지 못합니다",
    "조건을 행 하나의 UNIQUE나 CHECK 제약으로 쓸 수 있으면 격리 수준을 고민할 필요가 없습니다. 제약은 격리 수준과 관계없이 DB가 지킵니다",
    "읽은 결과로 아무것도 쓰지 않는 읽기 전용 트랜잭션. 서로 맞지 않는 값을 보는 문제는 읽기 스큐이고, 쓰기 스큐는 그 판단으로 쓰기까지 할 때입니다",
  ],
  tradeoffs: [
    "실행 결과: PostgreSQL 17의 READ COMMITTED와 REPEATABLE READ, MySQL 8.4 InnoDB의 READ COMMITTED와 REPEATABLE READ 모두, 일반 SELECT로 읽으면 두 트랜잭션이 각각 2명을 읽고 각자 빠진 뒤 둘 다 커밋해 당직 의사가 0명이 됐습니다.",
    "PostgreSQL REPEATABLE READ는 스냅샷 격리입니다. 문서도 이 수준이 직렬화 이상(serialization anomaly)을 빼고 나머지 현상을 막는다고 적습니다. 같은 행을 고치면 오류가 나지만, 쓰기 스큐는 서로 다른 행을 고치므로 충돌이 없습니다.",
    "PostgreSQL SERIALIZABLE은 SSI(Serializable Snapshot Isolation)로 구현돼 있습니다. 실행 결과 T1은 커밋했고 T2의 COMMIT이 SQLSTATE 40001, could not serialize access due to read/write dependencies among transactions로 실패했습니다. 잠금 대기는 없었습니다. 실제로 이상이 없는데 되돌리는 경우(false positive)도 있으므로, 이 수준을 쓰면 40001을 받은 트랜잭션을 처음부터 다시 실행하는 코드가 반드시 있어야 합니다. 조건에 관련된 트랜잭션이 모두 SERIALIZABLE이어야 보호됩니다.",
    "MySQL InnoDB SERIALIZABLE은 autocommit이 꺼져 있으면 일반 SELECT를 SELECT ... FOR SHARE로 바꿉니다. 실행 결과 두 트랜잭션이 모두 공유 잠금을 잡은 상태에서 T1의 UPDATE가 T2의 잠금을 기다렸고, T2의 UPDATE에서 교착 상태가 생겨 InnoDB가 T2를 ERROR 1213 (40001) Deadlock found when trying to get lock; try restarting transaction으로 되돌렸습니다. 그 뒤 T1의 UPDATE가 진행됐습니다. 즉 막기는 하지만 교착 상태와 재시도로 막습니다. autocommit이 켜져 있으면 SELECT가 따로 한 트랜잭션이 되어 이 보호가 없습니다.",
    "판단 근거가 되는 행이 이미 있으면 그 행을 SELECT ... FOR UPDATE로 읽어 막을 수 있습니다. 실행 결과 PostgreSQL READ COMMITTED와 InnoDB의 세 수준에서 T2의 FOR UPDATE가 T1의 커밋까지 기다린 뒤 1명만 읽고 빠지지 않았습니다. PostgreSQL REPEATABLE READ와 SERIALIZABLE에서는 기다린 끝에 40001, could not serialize access due to concurrent update가 났으므로 여기서도 재시도가 필요합니다.",
    "판단 근거가 '아직 없는 행'이면(같은 시간대 예약이 없는지 확인하고 넣기) FOR UPDATE는 잠글 행이 없습니다. 팬텀 때문에 생기는 쓰기 스큐입니다. 실행 결과 PostgreSQL READ COMMITTED와 REPEATABLE READ, InnoDB READ COMMITTED에서는 FOR UPDATE를 붙여도 두 예약이 모두 들어갔습니다. InnoDB REPEATABLE READ는 FOR UPDATE가 훑은 인덱스 범위에 next-key 잠금과 갭 잠금을 걸어 다른 세션의 삽입을 막습니다. 같은 방에 다른 시간대 예약이 있는 실행에서는 T2의 FOR UPDATE가 T1의 커밋까지 기다렸습니다. 빈 테이블 실행에서는 두 FOR UPDATE가 모두 갭 잠금을 잡았고, T1의 INSERT가 T2의 잠금을 기다리다 T2의 INSERT에서 교착 상태가 나 T2가 ERROR 1213 (40001)로 되돌려졌습니다. 잠금 범위는 인덱스와 조건에 따라 달라지므로 실제 쿼리로 확인해야 합니다.",
    "어떤 방법을 고를지: 조건을 제약으로 쓸 수 있으면 제약이 가장 확실합니다. PostgreSQL은 시간대가 겹치는 예약을 EXCLUDE USING GIST 제약으로 막을 수 있습니다(같은 방 조건을 함께 쓰려면 btree_gist 확장이 필요합니다). 근거 행이 이미 있고 몇 개 안 되면 FOR UPDATE가 단순하고 재시도가 적습니다. 조건이 여러 테이블에 걸치거나 아직 없는 행에 대한 것이면 PostgreSQL SERIALIZABLE과 재시도가 빠뜨릴 곳이 가장 적습니다. 잠글 행이 없을 때 잠글 대상을 일부러 만드는 방법(예: 방과 시간대마다 행을 미리 만들어 두기)도 있지만 데이터 모델에 동시성 장치가 섞입니다.",
    "PostgreSQL 문서는 SERIALIZABLE의 보호가 hot standby나 논리 복제본까지는 미치지 않는다고 적습니다. 복제본에서 읽은 값으로 판단해 주 서버에 쓰는 구조라면 REPEATABLE READ와 명시적 잠금을 주 서버에서 써야 합니다.",
  ],
  cases: [
    {
      title: "Jepsen: PostgreSQL 12.3의 SERIALIZABLE 버그",
      scenario:
        "2020년 Jepsen 분석에서 PostgreSQL SERIALIZABLE이 G2-item(쓰기 스큐)을 허용하는 사례를 찾았습니다. SSI의 충돌 검사가 잘못된 트랜잭션 ID를 보는 버그였고 12.4(2020-08-13)에서 고쳐졌습니다. 같은 분석은 PostgreSQL REPEATABLE READ가 스냅샷 격리이므로 G2-item이 버그가 아니라고 정리했습니다.",
      sourceLabel: "Jepsen: PostgreSQL 12.3",
      sourceUrl: "https://jepsen.io/analyses/postgresql-12.3",
    },
    {
      title: "CockroachDB 문서: 당직 의사 예시 (문서 예시)",
      scenario:
        "두 의사가 동시에 휴가를 신청하는 예시입니다. PostgreSQL READ COMMITTED에서는 둘 다 커밋해 당직이 0명이 되고, CockroachDB SERIALIZABLE에서는 나중 커밋이 40001 재시도 오류로 거부됩니다. 실제 사고가 아니라 벤더 문서의 예시입니다.",
      sourceLabel: "CockroachDB Docs: Serializable Transactions",
      sourceUrl: "https://www.cockroachlabs.com/docs/stable/demo-serializable",
    },
    {
      title: "PostgreSQL 문서: 회의실 예약 제약 (문서 예시)",
      scenario:
        "회의실 예약 테이블에 EXCLUDE USING GIST (room WITH =, during WITH &&) 제약을 걸어 같은 방의 시간대가 겹치는 행을 DB가 거부하게 합니다. 아직 없는 행에 대한 확인을 격리 수준 대신 제약으로 옮기는 방법입니다.",
      sourceLabel: "PostgreSQL 17 Docs: Range Types, Constraints on Ranges",
      sourceUrl: "https://www.postgresql.org/docs/17/rangetypes.html#RANGETYPES-CONSTRAINT",
    },
    {
      title: "PostgreSQL 위키: SSI 예시 (문서 예시)",
      scenario:
        "흰 공과 검은 공 색 바꾸기, 초과 인출 보호 같은 쓰기 스큐 예시를 SERIALIZABLE로 실행하면 한쪽이 could not serialize access 오류로 되돌려지고, 재시도하면 성공하거나 애플리케이션이 요청을 거절합니다.",
      sourceLabel: "PostgreSQL Wiki: SSI",
      sourceUrl: "https://wiki.postgresql.org/wiki/SSI",
    },
  ],
  alternatives: [
    {
      name: "트랜잭션 격리 수준",
      slug: "isolation-levels",
      reason:
        "두 DB 모두 SERIALIZABLE에서만 막고 REPEATABLE READ에서는 막지 못합니다. 막는 방식은 PostgreSQL이 SSI, InnoDB가 잠금입니다.",
    },
    {
      name: "직렬화 가능 스냅샷 격리",
      slug: "serializable-snapshot-isolation",
      reason:
        "잠금 대기 없이 읽기와 쓰기의 의존을 추적해 한쪽을 40001로 되돌립니다. PostgreSQL SERIALIZABLE이 이 방식입니다.",
    },
    {
      name: "비관적 잠금",
      slug: "pessimistic-locking",
      reason:
        "판단 근거 행이 이미 있으면 FOR UPDATE로 잠가 막습니다. 근거 행이 아직 없으면 PostgreSQL과 InnoDB READ COMMITTED에서는 잠글 대상이 없습니다.",
    },
    {
      name: "2단계 잠금",
      slug: "two-phase-locking",
      reason:
        "InnoDB SERIALIZABLE은 일반 SELECT도 공유 잠금으로 읽어 막지만, 실행해 보면 교착 상태로 한쪽이 되돌려집니다.",
    },
    {
      name: "팬텀 리드",
      slug: "phantom-read",
      reason:
        "조건에 맞는 행이 아직 없을 때 생기는 쓰기 스큐는 팬텀 문제입니다. PostgreSQL의 FOR UPDATE로는 막지 못하고, InnoDB REPEATABLE READ의 FOR UPDATE는 갭 잠금으로 막습니다.",
    },
    {
      name: "갱신 손실",
      slug: "lost-update",
      reason:
        "두 트랜잭션이 같은 행을 고치면 갱신 손실이고, 서로 다른 행을 고치면 쓰기 스큐입니다.",
    },
  ],
};
