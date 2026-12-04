import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/non-repeatable-read.tsv
// DB 동작은 research/verify/non-repeatable-read/results.tsv의 실제 실행 결과입니다 (postgres:17.12, mysql:8.4.13).
export const guide: PatternGuide = {
  origin:
    "ANSI SQL-92가 격리 수준을 정의하며 쓴 세 현상 중 둘째입니다. Berenson 등은 1995년 논문 「A Critique of ANSI SQL Isolation Levels」에서 이를 P2 Non-repeatable or Fuzzy Read로 정리했습니다. T1이 데이터를 읽고, T2가 그 데이터를 고치거나 지우고 커밋한 뒤, T1이 다시 읽으면 바뀐 값을 받거나 데이터가 사라진 것을 발견합니다. 논문은 T1이 실제로 다시 읽는 경우만 보는 좁은 해석(A2)으로는 T1이 두 값을 나눠 읽는 비일관 분석을 막지 못하므로, T1이 끝나기 전에 T2가 쓰는 것 자체를 막는 넓은 해석(P2)이 맞다고 보였습니다. ANSI 정의에서 반복 불가능한 읽기는 READ UNCOMMITTED와 READ COMMITTED에서 허용되고 REPEATABLE READ부터 막힙니다.",
  whenToUse: [
    "한 트랜잭션에서 같은 행을 두 번 이상 읽을 때. 확인할 때 읽고 계산할 때 다시 읽는 코드, 화면에 보인 값과 결제 때 읽은 값을 비교하는 코드가 해당합니다. 실행 결과 PostgreSQL 17과 MySQL 8.4 InnoDB의 READ COMMITTED에서 두 읽기는 100과 120이었습니다.",
    "일반 SELECT로 읽은 값을 근거로 나중에 그 행을 잠그거나 고칠 때. InnoDB REPEATABLE READ에서도 FOR UPDATE는 최신 값을 읽습니다. 실행 결과 같은 트랜잭션의 일반 SELECT는 100, FOR UPDATE는 120이었습니다.",
    "PostgreSQL에서 REPEATABLE READ로 올리려 할 때. 반복 불가능한 읽기는 사라지지만, 다른 트랜잭션이 고친 행을 잠그거나 고치면 40001로 되돌려집니다. 그 트랜잭션을 다시 실행하는 코드가 필요합니다.",
  ],
  whenNotToUse: [
    "조건에 맞는 행의 집합이 바뀔 때. 이것은 팬텀입니다. 반복 불가능한 읽기는 이미 읽은 행이 바뀌거나 사라지는 것입니다.",
    "아직 커밋되지 않은 값을 읽을 때. 이것은 더티 리드입니다. READ COMMITTED는 더티 리드를 막지만 반복 불가능한 읽기는 막지 않습니다.",
    "같은 행이 아니라 연관된 두 행을 나눠 읽을 때. 이것은 읽기 스큐입니다. Berenson 등은 반복 불가능한 읽기를 두 항목이 같은 읽기 스큐의 특수한 경우로 봤습니다.",
  ],
  cases: [
    {
      title: "PostgreSQL 문서: READ COMMITTED의 연속한 SELECT (문서 예시)",
      scenario:
        "한 트랜잭션 안의 두 SELECT가 다른 데이터를 봅니다. READ COMMITTED의 SELECT는 쿼리가 시작하기 전에 커밋된 데이터를 보므로, 두 SELECT 사이에 다른 트랜잭션이 커밋하면 결과가 달라집니다. REPEATABLE READ에서는 연속한 SELECT가 같은 데이터를 본다고 문서는 설명합니다.",
      sourceLabel: "PostgreSQL 17 Docs: Transaction Isolation",
      sourceUrl: "https://www.postgresql.org/docs/17/transaction-iso.html",
    },
    {
      title: "MySQL 문서: 일관 읽기와 최신 상태 (문서 예시)",
      scenario:
        "InnoDB REPEATABLE READ는 첫 스냅샷을 계속 읽습니다. 같은 트랜잭션의 일반 SELECT는 첫 읽기가 만든 스냅샷을 읽습니다. 문서 예시에서 세션 A는 B가 커밋한 행을 A 자신도 커밋한 뒤에야 봅니다. 최신 상태가 필요하면 READ COMMITTED나 잠금 읽기를 쓰라고 안내하고, FOR SHARE는 최신 행을 가진 트랜잭션이 끝날 때까지 기다린다고 설명합니다.",
      sourceLabel: "MySQL 8.4 Reference Manual: Consistent Nonlocking Reads",
      sourceUrl: "https://dev.mysql.com/doc/refman/8.4/en/innodb-consistent-read.html",
    },
    {
      title: "MySQL 문서: 부모 행 확인 뒤 자식 행 넣기 (문서 예시)",
      scenario:
        "일반 SELECT로 확인한 행이 쓰기 전에 사라질 수 있습니다. 일관 읽기로 부모 행이 있는지 확인하고 자식 행을 넣는 사이 다른 세션이 부모 행을 지울 수 있습니다. 문서는 SELECT ... FOR SHARE로 부모 행을 읽은 뒤 자식 행을 넣으라고 안내합니다.",
      sourceLabel: "MySQL 8.4 Reference Manual: Locking Reads",
      sourceUrl: "https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html",
    },
    {
      title: "SQL Server 문서: 공유 잠금으로 구현한 REPEATABLE READ (문서 예시)",
      scenario:
        "읽은 행의 공유 잠금을 트랜잭션 끝까지 쥡니다. 다른 트랜잭션은 현재 트랜잭션이 읽은 행을 고치지 못합니다. 문서는 이 때문에 기본 READ COMMITTED보다 동시성이 낮으니 필요할 때만 쓰라고 안내합니다.",
      sourceLabel: "Microsoft Learn: SET TRANSACTION ISOLATION LEVEL",
      sourceUrl:
        "https://learn.microsoft.com/en-us/sql/t-sql/statements/set-transaction-isolation-level-transact-sql",
    },
  ],
  alternatives: [
    {
      name: "트랜잭션 격리 수준",
      slug: "isolation-levels",
      reason:
        "ANSI 정의에서는 REPEATABLE READ 이상이 막습니다. 두 DB 모두 일반 SELECT는 막지만, InnoDB의 잠금 읽기는 최신 값을 봅니다.",
    },
    {
      name: "스냅샷 격리",
      slug: "snapshot-isolation",
      reason:
        "트랜잭션 내내 같은 스냅샷을 읽어 쓰기를 막지 않고도 같은 값을 봅니다. PostgreSQL REPEATABLE READ가 이 방식입니다.",
    },
    {
      name: "비관적 잠금",
      slug: "pessimistic-locking",
      reason:
        "읽은 행을 잠가 쓰기를 커밋까지 기다리게 합니다. FOR SHARE나 FOR UPDATE로 읽은 행은 다른 트랜잭션이 커밋 전까지 고치지 못합니다. 실행 결과 첫 읽기가 FOR SHARE면 두 DB의 네 수준 모두에서 T2의 UPDATE가 T1의 커밋까지 기다렸습니다.",
    },
    {
      name: "팬텀 리드",
      slug: "phantom-read",
      reason:
        "조건에 맞는 행의 집합이 바뀌는 현상입니다. 이미 읽은 행의 값이 바뀌거나 행이 사라지면 반복 불가능한 읽기입니다.",
    },
    {
      name: "더티 리드",
      slug: "dirty-read",
      reason:
        "커밋되지 않은 값을 읽는 현상입니다. 반복 불가능한 읽기는 커밋된 값이 두 읽기 사이에 바뀌는 것입니다.",
    },
  ],
};
