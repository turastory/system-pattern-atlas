import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/two-phase-locking.tsv
// DB 동작은 research/verify/two-phase-locking/results.tsv의 실제 실행 결과입니다 (mysql:8.4.13, postgres:17.12).
// 대기 시간은 T1이 트랜잭션을 1.5초 열어 두도록 짠 일정에서 나온 값입니다.
export const guide: PatternGuide = {
  origin:
    "Bernstein, Hadzilacos, Goodman의 1987년 책 「Concurrency Control and Recovery in Database Systems」 3장은 2PL이 Eswaran 등의 1976년 연구에서 소개됐다고 적습니다. 한 번 잠금을 푼 트랜잭션은 더 이상 잠금을 얻지 못한다는 규칙(two phase rule)이 이름의 출처입니다. 트랜잭션은 잠금을 얻는 growing phase와 푸는 shrinking phase로 나뉩니다. 같은 장은 거의 모든 구현이 잠금을 트랜잭션이 끝날 때 한꺼번에 푸는 Strict 2PL을 쓴다고 설명합니다.",
  whenToUse: [
    "MySQL InnoDB SERIALIZABLE을 쓸 때. InnoDB는 autocommit이 꺼져 있으면 일반 SELECT를 SELECT ... FOR SHARE로 바꾸고, 잠금을 커밋이나 롤백 때 풉니다. MySQL 8.4.13에서 실행한 결과 T1이 읽기만 한 행을 T2가 UPDATE하자 T1의 COMMIT까지 1,516ms 기다렸습니다.",
    "읽은 값으로 다른 행을 고치는 판단을 잠금으로 지켜야 할 때. 읽은 행에 공유 잠금이 커밋까지 남아 있어 다른 트랜잭션이 그 행을 고치지 못합니다. MySQL 문서는 FOR SHARE로 잠근 행을 다른 세션이 읽을 수는 있지만 커밋 전까지 고칠 수 없다고 설명합니다.",
    "잠금 대기와 교착 로그를 해석할 때. MySQL performance_schema.data_locks에서 읽은 행의 S,REC_NOT_GAP 잠금과 기다리는 쪽의 WAITING을 볼 수 있습니다. Strict 2PL을 알면 잠금이 왜 문장이 끝나도 남고 COMMIT에야 사라지는지 설명됩니다.",
  ],
  whenNotToUse: [
    "긴 읽기가 쓰기와 함께 돌 때. Strict 2PL에서는 읽기 잠금이 트랜잭션이 끝날 때까지 쓰기를 막습니다. MySQL 8.4.13 REPEATABLE READ에서는 같은 읽기가 잠금 없이 스냅샷을 읽었고 쓰기를 막지 않았습니다. 읽기는 MVCC 스냅샷에 맡깁니다.",
    "PostgreSQL에서 직렬화 가능성이 필요할 때. PostgreSQL SERIALIZABLE은 2PL이 아니라 SSI이고, 술어 잠금은 아무것도 막지 않습니다. PostgreSQL 17.12에서 실행한 결과 SERIALIZABLE로 읽은 행의 UPDATE가 1ms 만에 끝났습니다. 대신 직렬화 오류(40001)를 재시도합니다.",
    "여러 DB나 서비스의 커밋을 함께 정해야 할 때. 그것은 2단계 커밋의 문제입니다. 2PL은 트랜잭션이 잠금을 얻고 푸는 순서에 대한 규칙이고, 참여자 사이의 커밋 합의는 다루지 않습니다.",
  ],
  cases: [
    {
      title: "PostgreSQL 9.1: S2PL 대신 SSI (2012)",
      scenario:
        "PostgreSQL은 직렬화 가능 격리에 S2PL을 쓰지 않기로 했습니다. Ports와 Grittner는 직렬화를 지원하는 거의 모든 DB가 strict 2PL을 쓰지만, 2PL은 비용이 커 PostgreSQL에 직렬화 수준이 없었다고 적었습니다. 읽기가 쓰기를 막지 않는 MVCC에 익숙한 사용자는 추가 대기에 놀랄 것이고, 개발자 커뮤니티도 S2PL을 받아들이기 어려워했다고 적었습니다. 9.1의 SERIALIZABLE은 SSI로 구현했습니다.",
      sourceLabel: "Ports, Grittner: Serializable Snapshot Isolation in PostgreSQL (VLDB 2012)",
      sourceUrl: "https://www.vldb.org/pvldb/vol5/p1850_danrkports_vldb2012.pdf",
    },
    {
      title: "Google Spanner: 읽기 잠금과 wound-wait (문서 예시)",
      scenario:
        "읽기-쓰기 트랜잭션이 읽은 데이터에 공유 잠금을 잡습니다. 이 읽기 잠금은 serializable 격리에서만 잡습니다. 커밋 준비 때 잠금을 배타 잠금으로 올립니다. 교착은 wound-wait로 다뤄, 오래된 트랜잭션이 젊은 트랜잭션을 중단시킵니다.",
      sourceLabel: "Spanner docs: Transactions overview",
      sourceUrl: "https://docs.cloud.google.com/spanner/docs/transactions",
    },
    {
      title: "SQL Server: SERIALIZABLE의 범위 잠금 (문서 예시)",
      scenario:
        "읽은 키 범위를 트랜잭션이 끝날 때까지 잠급니다. SQL Server SERIALIZABLE은 문장의 검색 조건에 맞는 키 범위에 범위 잠금을 걸어 다른 트랜잭션의 갱신과 삽입을 막습니다. 문서는 동시성이 낮으니 필요할 때만 쓰라고 권합니다.",
      sourceLabel: "Microsoft Learn: SET TRANSACTION ISOLATION LEVEL",
      sourceUrl:
        "https://learn.microsoft.com/en-us/sql/t-sql/statements/set-transaction-isolation-level-transact-sql",
    },
    {
      title: "MySQL 문서: 공유 잠금에서 시작하는 교착 (문서 예시)",
      scenario:
        "공유 잠금을 쥔 두 클라이언트가 서로의 행을 고치려다 교착에 빠집니다. 클라이언트 A와 B가 각자 FOR SHARE로 한 행씩 잠그고 상대의 행을 UPDATE합니다. 이 예시에서 InnoDB는 교착을 일으킨 A를 ERROR 1213으로 롤백하고 B의 UPDATE를 진행시킵니다.",
      sourceLabel: "MySQL 8.4 Reference Manual: An InnoDB Deadlock Example",
      sourceUrl: "https://dev.mysql.com/doc/refman/8.4/en/innodb-deadlock-example.html",
    },
  ],
  alternatives: [
    {
      name: "다중 버전 동시성 제어",
      slug: "mvcc",
      reason:
        "읽기가 잠금 대신 이전 버전을 읽어 쓰기를 막지 않습니다. InnoDB는 일반 SELECT에 MVCC를, UPDATE와 잠금 읽기에 잠금을 함께 씁니다.",
    },
    {
      name: "직렬화 가능 스냅샷 격리",
      slug: "serializable-snapshot-isolation",
      reason:
        "잠금 대기 없이 직렬화 가능성을 얻습니다. PostgreSQL SERIALIZABLE의 방식이고, 위험한 의존이 보이면 한쪽을 40001로 되돌립니다.",
    },
    {
      name: "비관적 잠금",
      slug: "pessimistic-locking",
      reason:
        "필요한 행만 FOR UPDATE나 FOR SHARE로 잠급니다. 격리 수준 전체를 잠금 기반으로 바꾸지 않고 판단의 근거 행만 지킵니다.",
    },
    {
      name: "교착 상태",
      slug: "deadlock",
      reason:
        "잠금을 커밋까지 쥐는 2PL에서 생기는 비용입니다. 두 DB 모두 감지해 한쪽을 롤백하므로 재시도가 필요합니다.",
    },
    {
      name: "2단계 커밋",
      slug: "two-phase-commit",
      reason:
        "이름만 비슷합니다. 2PC는 여러 참여자의 커밋 합의 프로토콜이고, 2PL은 트랜잭션이 잠금을 얻고 푸는 순서에 대한 규칙입니다.",
    },
  ],
};
