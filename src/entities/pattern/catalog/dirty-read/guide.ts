import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/dirty-read.tsv
// DB 동작은 research/verify/dirty-read/results.tsv의 실제 실행 결과입니다 (postgres:17.12, mysql:8.4.13).
export const guide: PatternGuide = {
  origin:
    "ANSI SQL-92가 격리 수준을 정의하며 쓴 세 현상 중 첫째입니다. Berenson 등은 1995년 논문 「A Critique of ANSI SQL Isolation Levels」에서 이를 P1 Dirty Read로 정리했습니다. T1이 데이터를 고치고, T1이 커밋이나 롤백하기 전에 T2가 그 값을 읽습니다. T1이 롤백하면 T2는 커밋된 적 없는, 실제로 존재한 적 없는 값을 읽은 것입니다. 논문은 T1이 롤백한 경우만 보는 좁은 해석(A1)보다 커밋 전에 읽는 것 자체를 막는 넓은 해석(P1)이 표준의 의도라고 보였습니다. ANSI 정의에서 더티 리드는 READ UNCOMMITTED에서만 허용됩니다.",
  whenToUse: [
    "READ UNCOMMITTED나 NOLOCK을 쓰는 코드가 있을 때. MySQL InnoDB READ UNCOMMITTED는 SELECT를 잠그지 않고 실행하며, MySQL 문서는 이를 dirty read라고 부릅니다. SQL Server READ UNCOMMITTED는 모든 SELECT의 테이블에 NOLOCK을 붙인 것과 같습니다.",
    "읽은 값으로 판단하거나 그 값을 다른 곳에 남길 때. 품절 표시, 잔액 확인, 다른 저장소로 복사하는 배치가 해당합니다. 실행 결과 MySQL 8.4 READ UNCOMMITTED에서 T2는 T1이 곧 롤백할 재고 0을 읽었습니다.",
    "MySQL과 PostgreSQL 사이에서 격리 수준 설정을 옮길 때. 같은 READ UNCOMMITTED라도 PostgreSQL은 READ COMMITTED처럼 동작해 더티 리드가 없습니다. MySQL InnoDB에서는 실제로 커밋 전 값을 읽습니다.",
  ],
  whenNotToUse: [
    "두 읽기 사이에 커밋된 값이 바뀌는 문제일 때. 이것은 반복 불가능한 읽기입니다. READ COMMITTED는 더티 리드를 막지만 반복 불가능한 읽기는 막지 않습니다.",
    "PostgreSQL만 쓸 때. 네 수준 어디서도 더티 리드가 없습니다. 실행 결과 READ UNCOMMITTED에서도 T2는 커밋된 1을 읽었습니다.",
    "MySQL InnoDB를 기본 설정으로 쓸 때. 기본 수준인 REPEATABLE READ와 READ COMMITTED는 더티 리드를 막습니다. 세션이나 전역 설정을 READ-UNCOMMITTED로 바꾼 곳이 있는지만 확인합니다.",
  ],
  cases: [
    {
      title: "SQL Server 문서: READ UNCOMMITTED와 NOLOCK (문서 예시)",
      scenario:
        "잠금 없이 커밋되지 않은 변경을 읽습니다. READ UNCOMMITTED 트랜잭션은 공유 잠금을 걸지 않고, 다른 트랜잭션이 고친 행의 배타 잠금에도 막히지 않습니다. 문서는 이를 더티 리드라고 부르고, 트랜잭션의 모든 SELECT에서 모든 테이블에 NOLOCK을 붙인 것과 같다고 설명합니다.",
      sourceLabel: "Microsoft Learn: SET TRANSACTION ISOLATION LEVEL",
      sourceUrl:
        "https://learn.microsoft.com/en-us/sql/t-sql/statements/set-transaction-isolation-level-transact-sql",
    },
    {
      title: "SQL Server 문서: READ COMMITTED의 두 구현 (문서 예시)",
      scenario:
        "같은 READ COMMITTED를 잠금이나 행 버전으로 구현합니다. READ_COMMITTED_SNAPSHOT이 OFF(SQL Server 기본값)면 공유 잠금 때문에 다른 트랜잭션이 고친 행을 그 트랜잭션이 끝날 때까지 읽지 못합니다. ON이면 행 버전으로 문장 시작 시점의 스냅샷을 읽고, Azure SQL Database에서는 ON이 기본값입니다.",
      sourceLabel: "Microsoft Learn: SET TRANSACTION ISOLATION LEVEL",
      sourceUrl:
        "https://learn.microsoft.com/en-us/sql/t-sql/statements/set-transaction-isolation-level-transact-sql",
    },
    {
      title: "Hermitage: 제품별 더티 리드 시험",
      scenario:
        "같은 수준 이름이 더티 리드를 막는지 제품마다 시험했습니다. Hermitage는 더티 리드 계열을 G1a(Aborted Reads), G1b(Intermediate Reads), G1c(Circular Information Flow)로 나눠 시험합니다. MySQL InnoDB와 SQL Server의 read uncommitted는 셋 다 막지 못했고, 두 제품의 read committed 이상과 PostgreSQL에서 시험한 세 수준(read committed, repeatable read, serializable)은 셋 다 막았습니다.",
      sourceLabel: "GitHub: ept/hermitage",
      sourceUrl: "https://github.com/ept/hermitage",
    },
  ],
  alternatives: [
    {
      name: "트랜잭션 격리 수준",
      slug: "isolation-levels",
      reason:
        "ANSI 정의에서는 READ COMMITTED 이상이 막습니다. PostgreSQL은 READ UNCOMMITTED로 설정해도 READ COMMITTED처럼 동작합니다.",
    },
    {
      name: "다중 버전 동시성 제어",
      slug: "mvcc",
      reason:
        "기다리지 않고 커밋된 버전을 읽습니다. InnoDB READ COMMITTED와 REPEATABLE READ, PostgreSQL의 일반 SELECT가 이 방식으로 더티 리드를 피합니다.",
    },
    {
      name: "스냅샷 격리",
      slug: "snapshot-isolation",
      reason:
        "트랜잭션 시작 전에 커밋된 값만 읽습니다. Berenson 등은 스냅샷 격리의 타임스탬프 방식이 더티 리드(P1)를 막는다고 보였습니다.",
    },
    {
      name: "반복 불가능한 읽기",
      slug: "non-repeatable-read",
      reason:
        "커밋된 값이 두 읽기 사이에 바뀌는 현상입니다. 더티 리드는 커밋 안 된 값을 읽는 것이고, READ COMMITTED는 더티 리드만 막습니다.",
    },
  ],
};
