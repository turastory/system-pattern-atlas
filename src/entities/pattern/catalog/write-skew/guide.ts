import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/write-skew.tsv
// DB 동작은 research/verify/write-skew/results.tsv의 실제 실행 결과입니다 (postgres:17.12, mysql:8.4.13).
export const guide: PatternGuide = {
  origin:
    "Berenson 등이 1995년 논문 「A Critique of ANSI SQL Isolation Levels」에서 A5B Write Skew라고 이름 붙였습니다. T1과 T2가 모두 x와 y를 읽고, T2가 x를 써서 커밋한 뒤 T1이 y를 쓰면 x와 y 사이의 제약이 깨질 수 있습니다. 같은 논문은 스냅샷 격리가 이를 허용한다고 보였습니다. Hermitage 테스트 모음은 키로 읽는 G2-item과 조건으로 읽는 G2로 나눕니다. 당직 의사 예시는 Martin Kleppmann의 『Designing Data-Intensive Applications』에서 왔습니다.",
  whenToUse: [
    "여러 행으로 조건을 확인하고 다른 행을 고치거나 넣습니다. 당직 의사가 2명 이상이면 한 명이 빠지거나, 겹치는 예약이 없으면 넣거나, 잔액 합계가 충분하면 한 계좌에서 빼는 경우입니다.",
    "애플리케이션이 기본 격리 수준에서 이 확인을 합니다. 기본값은 PostgreSQL이 READ COMMITTED, MySQL InnoDB가 REPEATABLE READ입니다. 두 DB 모두 이 수준의 일반 SELECT로는 막지 못합니다.",
    "두 요청이 같은 확인을 거의 동시에 통과할 수 있습니다. 버튼 두 번 누르기, 재시도, 여러 서버 인스턴스가 원인입니다.",
  ],
  whenNotToUse: [
    "같은 행을 고치는 갱신 손실입니다. PostgreSQL REPEATABLE READ가 직렬화 오류로 막습니다.",
    "조건을 행 하나의 제약으로 쓸 수 있습니다. UNIQUE나 CHECK 제약은 격리 수준과 관계없이 DB가 지킵니다.",
    "읽기만 하는 트랜잭션입니다. 맞지 않는 값을 보는 것은 읽기 스큐이고, 그 판단으로 쓸 때 쓰기 스큐가 됩니다.",
  ],
  tradeoffs: [
    "READ COMMITTED와 REPEATABLE READ는 막지 못합니다. 실행 결과 PostgreSQL 17과 MySQL 8.4 InnoDB의 두 수준 모두 일반 SELECT로는 막지 못했습니다. 두 트랜잭션이 각각 2명을 읽고 빠진 뒤 둘 다 커밋해 당직이 0명이 됐습니다.",
    "스냅샷 격리는 다른 행 쓰기를 충돌로 보지 않습니다. PostgreSQL REPEATABLE READ는 스냅샷 격리라, 문서상 직렬화 이상(serialization anomaly)만 막지 못합니다. 쓰기 스큐는 다른 행을 고치므로 같은 행 충돌 오류가 나지 않습니다.",
    "PostgreSQL SERIALIZABLE은 막지만 재시도가 필요합니다. 방식은 SSI(Serializable Snapshot Isolation)입니다. 실행 결과 T1은 커밋했고, T2의 COMMIT은 잠금 대기 없이 SQLSTATE 40001, could not serialize access due to read/write dependencies among transactions로 실패했습니다. 이상이 없어도 되돌리는 false positive가 있으므로, 40001을 받으면 트랜잭션을 처음부터 다시 실행하는 코드가 반드시 필요합니다. 관련 트랜잭션이 모두 SERIALIZABLE이어야 보호됩니다.",
    "MySQL InnoDB SERIALIZABLE은 교착 상태와 재시도로 막습니다. autocommit이 꺼져 있으면 일반 SELECT가 SELECT ... FOR SHARE로 바뀌기 때문입니다. 실행 결과 두 트랜잭션이 공유 잠금을 잡았고, T1의 UPDATE가 T2를 기다리는 동안 T2의 UPDATE에서 교착 상태가 났습니다. InnoDB는 T2를 ERROR 1213 (40001) Deadlock found when trying to get lock; try restarting transaction으로 되돌렸고, T1의 UPDATE가 진행됐습니다. autocommit이 켜져 있으면 SELECT가 따로 한 트랜잭션이라 이 보호가 없습니다.",
    "근거 행이 이미 있으면 FOR UPDATE로 막습니다. 실행 결과 PostgreSQL READ COMMITTED와 InnoDB 세 수준에서는 T2의 SELECT ... FOR UPDATE가 T1의 커밋까지 기다린 뒤 1명을 읽고 빠지지 않았습니다. PostgreSQL REPEATABLE READ와 SERIALIZABLE에서는 기다린 끝에 40001, could not serialize access due to concurrent update가 나므로 재시도가 필요합니다.",
    "근거 행이 아직 없으면 FOR UPDATE가 잠글 행이 없습니다. 겹치는 예약이 없는지 확인하고 넣는 경우로, 팬텀으로 생기는 쓰기 스큐입니다. 실행 결과 PostgreSQL READ COMMITTED, REPEATABLE READ와 InnoDB READ COMMITTED에서는 FOR UPDATE를 붙여도 두 예약이 모두 들어갔습니다. InnoDB REPEATABLE READ는 FOR UPDATE가 훑은 인덱스 범위에 next-key 잠금과 갭 잠금을 걸어 다른 세션의 삽입을 막습니다. 같은 방에 다른 시간대 예약이 있으면 T2의 FOR UPDATE가 T1의 커밋까지 기다렸습니다. 빈 테이블에서는 두 FOR UPDATE가 모두 갭 잠금을 잡았고, T1의 INSERT가 T2를 기다리는 동안 T2의 INSERT에서 교착 상태가 나 T2가 ERROR 1213 (40001)로 되돌려졌습니다. 잠금 범위는 인덱스와 조건에 따라 다르므로 실제 쿼리로 확인합니다.",
    "제약으로 쓸 수 있으면 제약이 가장 확실합니다. PostgreSQL은 겹치는 예약을 EXCLUDE USING GIST 제약으로 막습니다(같은 방 조건까지 쓰려면 btree_gist 확장 필요). 근거 행이 있고 적으면 FOR UPDATE가 단순하고 재시도가 적습니다. 여러 테이블에 걸치거나 아직 없는 행이 대상이면 PostgreSQL SERIALIZABLE과 재시도가 가장 덜 빠뜨립니다. 잠글 행을 미리 만드는 방법(예: 방과 시간대마다 행 하나)도 있지만, 데이터 모델에 동시성 장치가 섞입니다.",
    "PostgreSQL SERIALIZABLE은 복제본 읽기를 보호하지 않습니다. hot standby와 논리 복제본에는 아직 이 보호가 미치지 않습니다. 복제본에서 읽고 주 서버에 쓴다면, 주 서버에서 REPEATABLE READ와 명시적 잠금을 씁니다.",
  ],
  cases: [
    {
      title: "Jepsen: PostgreSQL 12.3의 SERIALIZABLE 버그",
      scenario:
        "SERIALIZABLE에서 쓰기 스큐가 나는 버그를 찾았습니다. 2020년 Jepsen이 PostgreSQL 12.3 SERIALIZABLE에서 G2-item(쓰기 스큐)을 찾았습니다. SSI 충돌 검사가 잘못된 트랜잭션 ID를 보는 버그였고, 12.4(2020-08-13)에서 고쳐졌습니다. REPEATABLE READ의 G2-item은 스냅샷 격리의 성질이라 버그가 아니라고 봤습니다.",
      sourceLabel: "Jepsen: PostgreSQL 12.3",
      sourceUrl: "https://jepsen.io/analyses/postgresql-12.3",
    },
    {
      title: "CockroachDB 문서: 당직 의사 예시 (문서 예시)",
      scenario:
        "같은 휴가 신청이 격리 수준에 따라 다르게 끝납니다. 두 의사가 동시에 휴가를 신청하면 PostgreSQL READ COMMITTED에서는 둘 다 커밋해 당직이 0명이 됩니다. CockroachDB SERIALIZABLE에서는 나중 커밋이 40001 재시도 오류로 거부됩니다.",
      sourceLabel: "CockroachDB Docs: Serializable Transactions",
      sourceUrl: "https://www.cockroachlabs.com/docs/stable/demo-serializable",
    },
    {
      title: "PostgreSQL 문서: 회의실 예약 제약 (문서 예시)",
      scenario:
        "같은 방의 겹치는 예약을 DB 제약으로 거부합니다. EXCLUDE USING GIST (room WITH =, during WITH &&) 제약을 씁니다. 아직 없는 행의 확인을 격리 수준 대신 제약에 맡기는 방법입니다.",
      sourceLabel: "PostgreSQL 17 Docs: Range Types, Constraints on Ranges",
      sourceUrl: "https://www.postgresql.org/docs/17/rangetypes.html#RANGETYPES-CONSTRAINT",
    },
    {
      title: "PostgreSQL 위키: SSI 예시 (문서 예시)",
      scenario:
        "SERIALIZABLE에서 한쪽이 직렬화 오류로 되돌려집니다. 흰 공과 검은 공 바꾸기, 초과 인출 보호 예시를 SERIALIZABLE로 실행하면 한쪽이 could not serialize access로 되돌려집니다. 재시도하면 성공하거나 애플리케이션이 요청을 거절합니다.",
      sourceLabel: "PostgreSQL Wiki: SSI",
      sourceUrl: "https://wiki.postgresql.org/wiki/SSI",
    },
  ],
  alternatives: [
    {
      name: "트랜잭션 격리 수준",
      slug: "isolation-levels",
      reason: "두 DB 모두 SERIALIZABLE에서만 막습니다. PostgreSQL은 SSI, InnoDB는 잠금을 씁니다.",
    },
    {
      name: "직렬화 가능 스냅샷 격리",
      slug: "serializable-snapshot-isolation",
      reason:
        "잠금 대기 없이 한쪽을 40001로 되돌립니다. 읽기/쓰기 의존을 추적하는 PostgreSQL SERIALIZABLE의 방식입니다.",
    },
    {
      name: "비관적 잠금",
      slug: "pessimistic-locking",
      reason:
        "근거 행이 있으면 FOR UPDATE로 막습니다. 없으면 PostgreSQL과 InnoDB READ COMMITTED에서는 잠글 대상이 없습니다.",
    },
    {
      name: "2단계 잠금",
      slug: "two-phase-locking",
      reason:
        "InnoDB SERIALIZABLE은 일반 SELECT도 공유 잠금으로 읽어 막습니다. 대신 교착 상태로 한쪽이 되돌려집니다.",
    },
    {
      name: "팬텀 리드",
      slug: "phantom-read",
      reason:
        "아직 없는 행에 대한 쓰기 스큐입니다. PostgreSQL FOR UPDATE로는 못 막고, InnoDB REPEATABLE READ FOR UPDATE는 갭 잠금으로 막습니다.",
    },
    {
      name: "갱신 손실",
      slug: "lost-update",
      reason: "같은 행을 고치면 갱신 손실입니다. 다른 행을 고치면 쓰기 스큐입니다.",
    },
  ],
};
