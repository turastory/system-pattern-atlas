import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/read-skew.tsv
// DB 동작은 research/verify/read-skew/results.tsv의 실제 실행 결과입니다 (postgres:17.12, mysql:8.4.13).
export const guide: PatternGuide = {
  origin:
    "Berenson 등이 1995년 논문 「A Critique of ANSI SQL Isolation Levels」에서 A5A Read Skew라고 이름 붙였습니다. T1이 x를 읽은 뒤 T2가 x와 y를 고쳐 커밋하고, 그다음 T1이 y를 읽으면 T1은 맞지 않는 상태를 봅니다. 같은 논문은 READ COMMITTED에서는 일어나지만 스냅샷 격리에서는 일어나지 않는다고 보였고, 같은 행을 두 번 읽는 반복 불가능한 읽기(P2)를 x와 y가 같은 특수한 경우로 봤습니다. Hermitage 테스트 모음은 G-single이라는 이름으로 분류합니다.",
  whenToUse: [
    "연관된 값을 여러 쿼리로 나눠 읽을 때. 계좌 여러 개의 잔액, 합계와 상세를 따로 읽는 리포트, 백업과 내보내기가 그렇습니다. 두 쿼리 사이에 커밋된 변경이 뒤 쿼리에만 보이면 합계가 맞지 않습니다.",
    "READ COMMITTED에서 여러 문장으로 읽을 때. PostgreSQL과 InnoDB의 READ COMMITTED는 문장마다 새 스냅샷을 읽습니다. PostgreSQL은 이 수준이 기본값입니다. 실행 결과 두 DB 모두 T1이 x = 50, y = 60을 읽어 합계 110을 봤습니다.",
    "InnoDB에서 스냅샷 읽기와 잠금 읽기를 섞을 때. InnoDB의 FOR SHARE와 FOR UPDATE는 스냅샷이 아니라 최신 커밋 행을 읽습니다. 실행 결과 REPEATABLE READ에서도 일반 SELECT로 x = 50, FOR SHARE로 y = 60을 읽었습니다.",
  ],
  whenNotToUse: [
    "같은 행을 두 번 읽을 때. 같은 행의 값이 바뀌어 보이는 것은 반복 불가능한 읽기이고, 읽기 스큐에서 x와 y가 같은 특수한 경우입니다.",
    "어긋난 값으로 다른 행을 고칠 때. 판단을 쓰기로 옮기면 쓰기 스큐입니다. 스냅샷 격리는 읽기 스큐를 막지만 쓰기 스큐는 막지 못합니다.",
    "한 문장으로 읽을 수 있을 때. PostgreSQL READ COMMITTED에서도 SELECT 한 문장은 그 문장이 시작한 순간의 스냅샷을 봅니다. 합계를 한 쿼리로 구하면 격리 수준을 올리지 않아도 됩니다.",
  ],
  cases: [
    {
      title: "MySQL mysqldump --single-transaction",
      scenario:
        "덤프 전체를 한 스냅샷에서 읽습니다. 이 옵션은 격리 수준을 REPEATABLE READ로 두고 START TRANSACTION을 보낸 뒤 덤프해, 애플리케이션을 막지 않고 그 시점의 일관된 상태를 남깁니다. InnoDB 같은 트랜잭션 테이블에만 해당하고, 덤프 중 다른 연결의 ALTER TABLE 같은 DDL은 스냅샷으로 격리되지 않습니다.",
      sourceLabel: "MySQL 8.4 Reference Manual: mysqldump",
      sourceUrl: "https://dev.mysql.com/doc/refman/8.4/en/mysqldump.html",
    },
    {
      title: "PostgreSQL pg_dump의 일관된 백업",
      scenario:
        "DB를 쓰는 중에도 한 시점의 백업을 만듭니다. pg_dump는 다른 사용자의 읽기와 쓰기를 막지 않고 일관된 백업을 만든다고 문서에 적혀 있습니다. 병렬 덤프(-j)는 연결이 여러 개라 synchronized snapshot으로 모든 워커가 같은 데이터를 보게 하고, 이 기능이 없으면 백업이 일관되지 않을 수 있다고 설명합니다.",
      sourceLabel: "PostgreSQL 17 Docs: pg_dump",
      sourceUrl: "https://www.postgresql.org/docs/17/app-pgdump.html",
    },
    {
      title: "Hermitage: 격리 수준별 G-single 결과",
      scenario:
        "같은 이름의 격리 수준도 제품마다 읽기 스큐를 다르게 막습니다. Hermitage 표에서 PostgreSQL은 READ COMMITTED에서만 G-single(읽기 스큐)을 허용합니다. MySQL InnoDB는 READ COMMITTED에서 허용하고, REPEATABLE READ에서는 읽기만 하는 트랜잭션일 때만 막습니다.",
      sourceLabel: "Hermitage (Martin Kleppmann)",
      sourceUrl: "https://github.com/ept/hermitage",
    },
  ],
  alternatives: [
    {
      name: "스냅샷 격리",
      slug: "snapshot-isolation",
      reason:
        "트랜잭션 하나가 한 스냅샷에서 읽어 연관된 값이 서로 맞습니다. PostgreSQL REPEATABLE READ가 이 방식입니다.",
    },
    {
      name: "비관적 잠금",
      slug: "pessimistic-locking",
      reason:
        "읽을 행을 FOR SHARE로 먼저 잠그면 고치려는 트랜잭션이 기다립니다. 대신 읽는 동안 쓰기가 멈춥니다.",
    },
    {
      name: "쓰기 스큐",
      slug: "write-skew",
      reason:
        "쓰기 스큐는 어긋난 판단으로 쓰기까지 합니다. 읽기 스큐는 어긋난 값을 보기만 하고, 스냅샷 격리는 쓰기 스큐를 막지 못합니다.",
    },
    {
      name: "직렬화 가능 스냅샷 격리",
      slug: "serializable-snapshot-isolation",
      reason:
        "읽기 전용 리포트도 직렬 순서와 맞아야 할 때 씁니다. PostgreSQL은 SERIALIZABLE READ ONLY DEFERRABLE로 안전한 스냅샷을 기다린 뒤 읽습니다.",
    },
    {
      name: "트랜잭션 격리 수준",
      slug: "isolation-levels",
      reason:
        "읽기 스큐는 ANSI 표의 현상에 없습니다. 제품의 각 수준이 이를 막는지는 그 항목의 실행 결과로 비교합니다.",
    },
    {
      name: "반복 불가능한 읽기",
      slug: "non-repeatable-read",
      reason:
        "같은 행을 두 번 읽어 다른 값을 보는 경우입니다. 읽기 스큐에서 두 행이 같은 행일 때입니다.",
    },
  ],
};
