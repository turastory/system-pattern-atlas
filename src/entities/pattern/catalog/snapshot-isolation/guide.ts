import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/snapshot-isolation.tsv
// DB 동작은 research/verify/snapshot-isolation/results.tsv의 실제 실행 결과입니다 (postgres:17.12, mysql:8.4.13).
export const guide: PatternGuide = {
  origin:
    "Berenson 등이 1995년 「A Critique of ANSI SQL Isolation Levels」에서 정의했습니다. 트랜잭션은 시작 시점(Start-Timestamp)에 커밋된 데이터의 스냅샷을 읽고, 자기 실행 구간에 커밋된 다른 트랜잭션과 같은 데이터를 썼다면 커밋하지 못합니다. 논문은 이 규칙을 first-committer-wins라고 불렀습니다. Fekete, O'Neil, O'Neil은 2004년 Oracle이 이를 SERIALIZABLE이라는 이름으로 구현하며 커밋 때가 아니라 갱신 때 검사한다고 설명하고, 이 변형을 first-updater-wins라고 불렀습니다. 같은 글은 읽기만 하는 트랜잭션도 직렬화되지 않는 결과를 볼 수 있음을 보였습니다. Cahill, Röhm, Fekete는 2008년 이 위에 위험한 읽기/쓰기 의존을 찾는 SSI를 더했고, PostgreSQL 9.1이 이를 SERIALIZABLE로 처음 제품에 넣었습니다(Ports, Grittner 2012).",
  whenToUse: [
    "여러 쿼리로 읽는 값이 서로 맞아야 합니다. 합계와 상세를 따로 읽는 리포트, 백업, 내보내기가 그렇습니다. 스냅샷 하나에서 읽으면 중간에 커밋된 이체가 한쪽 쿼리에만 보이는 읽기 스큐가 없습니다.",
    "읽고 같은 행을 고치는 트랜잭션에서 갱신 손실을 막아야 합니다. PostgreSQL REPEATABLE READ에서는 늦게 고친 쪽이 40001로 되돌려지므로, 재시도하면 새 스냅샷에서 다시 계산합니다.",
    "긴 읽기가 쓰기를 막거나 쓰기를 기다리면 안 됩니다. 스냅샷 읽기는 잠금을 잡지 않아, 읽기와 쓰기가 서로 기다리지 않습니다.",
  ],
  whenNotToUse: [
    "판단의 근거가 된 행과 고치는 행이 다릅니다. 이것은 쓰기 스큐이며 스냅샷 격리는 다른 행 쓰기를 충돌로 보지 않습니다. PostgreSQL SERIALIZABLE이나 근거 행의 FOR UPDATE를 씁니다.",
    "InnoDB REPEATABLE READ에 쓰기 충돌 검사를 기대합니다. InnoDB의 UPDATE와 잠금 읽기는 최신 커밋 행에 작동하고, 동시 갱신을 쓰기 충돌 오류로 거부하지 않습니다. 읽고 고치는 코드는 SELECT ... FOR UPDATE로 먼저 잠급니다.",
    "읽기 전용 결과가 다른 트랜잭션의 판단과 맞아야 합니다. 스냅샷 격리에서는 읽기만 하는 트랜잭션도 어떤 직렬 순서와도 맞지 않는 상태를 볼 수 있습니다. PostgreSQL에서는 SERIALIZABLE READ ONLY DEFERRABLE로 읽습니다.",
  ],
  tradeoffs: [
    "스냅샷은 BEGIN이 아니라 첫 문장에서 잡힙니다. PostgreSQL은 BEGIN 뒤 첫 문장에서, InnoDB는 첫 일반 읽기에서 스냅샷을 만듭니다. 실행 결과 두 DB 모두 BEGIN과 첫 읽기 사이에 커밋된 값(11)을 읽었고, 첫 읽기 뒤에 커밋된 값(12)은 끝까지 보지 않았습니다. InnoDB에서 시작 시점에 고정하려면 START TRANSACTION WITH CONSISTENT SNAPSHOT을 씁니다.",
    "PostgreSQL에서는 같은 행을 먼저 고친 쪽이 이깁니다. 늦게 고친 쪽은 먼저 고친 트랜잭션이 끝날 때까지 기다리고, 그쪽이 커밋하면 40001 could not serialize access due to concurrent update로 되돌려집니다. 실행 결과 먼저 고친 쪽이 롤백하자 기다리던 쓰기가 진행됐고, 이미 커밋된 뒤 고치려 하자 기다림 없이 바로 실패했습니다. 값을 계산하지 않는 UPDATE ... SET v = v + 1도 40001로 거부됐으므로, 이 수준의 쓰기 트랜잭션에는 모두 재시도 코드가 필요합니다. READ COMMITTED에서는 같은 갱신을 두 DB 모두 최신 값에 더해 12가 됐습니다.",
    "InnoDB REPEATABLE READ는 스냅샷 격리가 아닙니다. 실행 결과 같은 행을 읽고 고친 두 트랜잭션이 모두 커밋해 갱신 하나가 사라졌습니다. v = v + 1로 고친 쪽은 10을 읽었지만 쓰기 뒤에는 12를 봐, 같은 트랜잭션 안에서도 스냅샷과 최신 행이 섞입니다.",
    "읽기만 하는 트랜잭션도 이상한 결과를 봅니다. Fekete 등의 예시를 실행한 결과, 두 DB의 REPEATABLE READ에서 리포트는 예금 20만 반영된 x=0, y=20을 출력했는데 출금은 잔액 부족 수수료 1을 물어 x=-11로 끝났습니다. PostgreSQL SERIALIZABLE은 출금 트랜잭션의 쓰기를 40001 read/write dependencies로 거부했습니다. InnoDB SERIALIZABLE은 리포트의 읽기를 교착 상태(ERROR 1213)로 되돌렸습니다.",
    "오래 열린 스냅샷은 지워야 할 행 버전을 붙잡습니다. PostgreSQL에서 열린 트랜잭션은 그 트랜잭션만 볼 수 있는 dead tuple을 VACUUM이 지우지 못하게 해 테이블이 커질 수 있습니다. idle_in_transaction_session_timeout과 PostgreSQL 17의 transaction_timeout으로 끝냅니다. 오래 도는 쓰기 트랜잭션은 그사이 다른 트랜잭션이 고친 행을 만날 가능성이 커 되돌려지기 쉽습니다.",
  ],
  cases: [
    {
      title: "Oracle Database: SERIALIZABLE이라는 이름의 스냅샷 격리",
      scenario:
        "SERIALIZABLE을 고르면 스냅샷 격리가 적용됩니다. Oracle의 serializable 트랜잭션은 트랜잭션 시작 시점에 커밋된 변경만 보고, 그 뒤 커밋된 행을 고치려 하면 ORA-08177로 실패합니다. Fekete 등은 이것이 first-updater-wins를 쓰는 스냅샷 격리라 쓰기 스큐를 막지 못한다고 지적했습니다.",
      sourceLabel: "Oracle Database 19c Concepts: Data Concurrency and Consistency",
      sourceUrl:
        "https://docs.oracle.com/en/database/oracle/oracle-database/19/cncpt/data-concurrency-and-consistency.html",
    },
    {
      title: "SQL Server: SNAPSHOT 격리와 갱신 충돌 (문서 예시)",
      scenario:
        "같은 행을 먼저 고쳐 커밋한 쪽이 이기고 늦은 쪽은 자동으로 롤백됩니다. 데이터베이스에 ALLOW_SNAPSHOT_ISOLATION을 켜야 쓸 수 있고, 트랜잭션은 시작 시점의 행 버전을 읽습니다. 시작 뒤 바뀐 행을 고치려 하면 오류 3960과 함께 되돌려집니다.",
      sourceLabel: "Microsoft Learn: Snapshot Isolation in SQL Server",
      sourceUrl:
        "https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/sql/snapshot-isolation-in-sql-server",
    },
    {
      title: "PostgreSQL 위키: Deposit Report (문서 예시)",
      scenario:
        "읽기 전용 리포트가 닫힌 배치에서 영수증 하나를 놓칩니다. 한 트랜잭션이 배치 1에 영수증을 넣는 동안 다른 트랜잭션이 배치 번호를 2로 올리고 커밋하면, 그 뒤 시작한 리포트는 배치 1에 아직 없는 영수증을 빼고 합계를 냅니다. REPEATABLE READ에서는 조용히 지나가고, SERIALIZABLE에서는 한 트랜잭션이 되돌려져 재시도 뒤 영수증이 배치 2로 들어갑니다.",
      sourceLabel: "PostgreSQL Wiki: SSI",
      sourceUrl: "https://wiki.postgresql.org/wiki/SSI#Deposit_Report",
    },
  ],
  alternatives: [
    {
      name: "트랜잭션 격리 수준",
      slug: "isolation-levels",
      reason:
        "ANSI 네 수준에는 스냅샷 격리가 없습니다. 제품마다 어느 이름에 붙였는지 이 항목의 표에서 비교합니다.",
    },
    {
      name: "직렬화 가능 스냅샷 격리",
      reason:
        "스냅샷 격리 위에서 위험한 읽기/쓰기 의존을 찾아 한쪽을 되돌립니다. 쓰기 스큐와 읽기 전용 이상까지 막고, PostgreSQL SERIALIZABLE이 이 방식입니다.",
    },
    {
      name: "쓰기 스큐",
      slug: "write-skew",
      reason: "스냅샷 격리가 막지 못하는 대표 이상입니다. 실행 결과와 대처는 이 항목에 있습니다.",
    },
    {
      name: "갱신 손실",
      slug: "lost-update",
      reason:
        "first-updater-wins가 막는 이상입니다. PostgreSQL REPEATABLE READ는 막고 InnoDB REPEATABLE READ는 막지 못합니다.",
    },
    {
      name: "비관적 잠금",
      slug: "pessimistic-locking",
      reason:
        "읽을 때 FOR UPDATE로 잠그면 충돌을 오류 대신 대기로 풉니다. InnoDB에서 읽고 고치는 코드는 이쪽이 필요합니다.",
    },
    {
      name: "다중 버전 동시성 제어",
      slug: "mvcc",
      reason:
        "스냅샷을 만드는 방법입니다. 행의 이전 버전을 남겨 두어야 시작 시점의 값을 읽을 수 있습니다.",
    },
  ],
};
