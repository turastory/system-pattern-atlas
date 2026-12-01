import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/mvcc.tsv
// DB 동작은 research/verify/mvcc/results.tsv의 실제 실행 결과입니다 (postgres:17.12, mysql:8.4.13).
export const guide: PatternGuide = {
  origin:
    "Bernstein, Hadzilacos, Goodman은 1987년 책 「Concurrency Control and Recovery in Database Systems」 5장에서 다중 버전 동시성 제어를 정리했습니다. 쓰기마다 데이터의 새 버전을 만들고, 늦게 도착한 읽기는 거부하는 대신 이전 버전을 읽게 합니다. 같은 장은 버전을 보관할 저장 공간과, 진행 중인 트랜잭션에 맞춰 버전을 지우는 작업을 비용으로 꼽았습니다. 이 책의 참고 문헌 주석은 다중 버전 타임스탬프 순서 기법이 Reed의 1978년, 1979년, 1983년 연구에서 소개됐다고 적었습니다.",
  whenToUse: [
    "긴 읽기와 쓰기가 같은 테이블에서 함께 돕니다. PostgreSQL 문서는 MVCC에서 읽기가 쓰기를 막지 않고 쓰기도 읽기를 막지 않는다고 설명합니다. InnoDB의 일관된 읽기도 잠금을 잡지 않아 그동안 다른 세션이 테이블을 고칠 수 있습니다. 읽기가 어느 시점의 스냅샷을 보는지는 스냅샷 격리와 트랜잭션 격리 수준 항목에서 다룹니다.",
    "갱신이 많은 테이블이 정리 속도보다 빨리 커집니다. 이전 버전이 어디에 쌓이고 무엇이 지우는지 알아야 원인을 찾습니다. PostgreSQL에서는 pg_stat_user_tables.n_dead_tup과 VACUUM VERBOSE의 dead but not yet removable을, InnoDB에서는 History list length를 봅니다.",
    "DB 엔진을 고르거나 갱신이 잦은 테이블을 설계합니다. PostgreSQL은 갱신마다 행 전체의 새 버전을 쓰고, HOT 갱신이 아니면 모든 인덱스에 새 항목을 넣습니다. InnoDB는 클러스터드 인덱스의 행을 제자리에서 고치고 이전 값은 undo 로그에 남깁니다.",
  ],
  whenNotToUse: [
    "같은 행을 고치는 두 쓰기를 막아 주지 않습니다. 버전은 읽기용이고, 같은 행에 대한 쓰기는 두 DB 모두 행 잠금으로 줄을 세웁니다. PostgreSQL READ COMMITTED의 UPDATE는 먼저 고친 트랜잭션이 끝날 때까지 기다린 뒤 새 버전에 적용됩니다. 읽고 고치는 코드의 갱신 손실은 비관적 잠금이나 낙관적 잠금으로 막습니다.",
    "트랜잭션을 몇 분, 몇 시간씩 열어 두는 작업입니다. 열린 스냅샷이 볼 수 있는 버전은 VACUUM도 purge도 지우지 못합니다. MySQL 문서는 일관된 읽기만 하는 트랜잭션도 주기적으로 커밋하라고 권하고, mysqldump --single-transaction과 커밋을 잊은 SELECT를 예로 듭니다. 배치는 작은 트랜잭션으로 나눠 커밋하고, 붙잡고 있는 세션은 pg_stat_activity.backend_xmin과 information_schema.INNODB_TRX로 찾습니다.",
    "한 행을 아주 자주 고치는 카운터입니다. 갱신마다 버전이 하나씩 생깁니다. PostgreSQL에서는 정리되기 전까지 새 트랜잭션의 읽기도 이전 버전을 건너야 합니다. PostgreSQL 17.12에서 실행한 결과 스냅샷이 열린 채 한 행을 10,000번 고치자 기본 키로 그 행을 찾는 데 버퍼 46개를 읽었습니다. 갱신 전과 VACUUM 뒤에는 2개였고, 새 트랜잭션과 오래된 트랜잭션이 똑같이 46개를 읽었습니다.",
  ],
  tradeoffs: [
    "PostgreSQL은 버전을 테이블 안에 둡니다. PostgreSQL 17.12에서 실행한 결과 행 하나를 세 번 고치자 같은 페이지에 튜플 네 개가 생겼고, 앞의 세 튜플의 t_xmax는 다음 버전을 만든 트랜잭션 id였습니다(pageinspect). 열린 REPEATABLE READ 트랜잭션은 첫 버전(10)을, 새 트랜잭션은 마지막 버전(13)을 읽었습니다. 그 트랜잭션이 열려 있는 동안 VACUUM VERBOSE는 3 are dead but not yet removable을 보고했고, 커밋 뒤에는 세 튜플을 지웠습니다.",
    "일반 VACUUM은 공간을 재사용할 뿐 보통 테이블을 줄이지 않습니다. 운영체제에 공간을 돌려주는 것은 테이블 끝 페이지가 통째로 비고 배타 잠금을 쉽게 얻을 때뿐입니다. PostgreSQL 17.12에서 실행한 결과 10,000행(173페이지) 테이블을 스냅샷이 열린 채 네 번 모두 고치자 863페이지가 됐습니다. 커밋 뒤 VACUUM이 40,000개를 지웠지만 크기는 863페이지 그대로였고, 순차 스캔은 여전히 863페이지를 읽었습니다. 같은 갱신을 다시 네 번 해도 늘지 않았고, VACUUM FULL로 다시 써야 173페이지가 됐습니다. VACUUM FULL은 테이블에 ACCESS EXCLUSIVE 잠금을 잡습니다. 스냅샷 없이 매번 VACUUM한 대조 실행은 345페이지였습니다.",
    "InnoDB에서는 오래된 읽기가 비용을 냅니다. 행은 제자리에서 바뀌므로 MySQL 8.4.13에서 실행한 결과 테이블 파일과 undo 테이블스페이스 크기가 그대로였습니다. 스냅샷이 열린 채 한 행을 10,000번 고치자 History list length가 24에서 10,003으로 늘었습니다. 그 행을 읽는 데 오래된 트랜잭션은 undo를 거슬러 새 트랜잭션보다 몇 배 오래 걸렸습니다. 이 실행의 7회 중앙값은 4.97ms와 0.73ms였고, 시간은 실행마다 다릅니다. 커밋 뒤 History list length는 1초 뒤 측정에서 1,604였지만, 갱신 트랜잭션이 3개나 4개뿐인 다른 시나리오에서는 10초 동안 줄지 않았습니다. MySQL 문서는 purge가 주기적으로 돈다고만 적고, 목록이 언제 줄어드는지는 정하지 않습니다.",
    "autovacuum은 dead tuple이 임계값을 넘어야 돕니다. 임계값은 autovacuum_vacuum_threshold + autovacuum_vacuum_scale_factor × reltuples이고 기본값은 50과 0.2입니다. 1억 행 테이블이면 약 2,000만 개가 쌓여야 시작하므로 큰 테이블은 테이블별로 scale factor를 낮춥니다. 임계값을 넘어도 열린 스냅샷이 볼 수 있는 버전은 지우지 못합니다.",
    "PostgreSQL은 트랜잭션 id 소진도 VACUUM으로 막습니다. 트랜잭션 id는 32비트라, 테이블마다 적어도 20억 트랜잭션에 한 번은 VACUUM이 오래된 행을 frozen으로 표시해야 합니다. autovacuum을 꺼도 이 VACUUM은 autovacuum_freeze_max_age(기본 2억)에 따라 실행됩니다.",
  ],
  cases: [
    {
      title: "Uber: PostgreSQL에서 MySQL로 (2016)",
      scenario:
        "PostgreSQL 쓰기 비효율이 MySQL 이전 이유 중 하나였습니다. PostgreSQL은 갱신마다 새 위치(ctid)에 튜플을 쓰고, 튜플 위치가 바뀌면 모든 인덱스를 고쳐야 합니다. Uber는 보조 인덱스가 많은 테이블에서 이 비효율이 크다고 적었습니다. InnoDB는 행을 제자리에서 고치고 이전 행을 rollback segment에 두며, 보조 인덱스가 기본 키를 가리켜 바뀐 컬럼의 인덱스만 고칩니다. 대신 보조 인덱스 조회는 인덱스 두 개를 찾아야 해 InnoDB가 조금 불리하다고 적었습니다. 이 글은 HOT 갱신은 다루지 않습니다.",
      sourceLabel: "Uber Engineering: Why Uber Engineering Switched from Postgres to MySQL",
      sourceUrl: "https://www.uber.com/blog/postgres-to-mysql-migration/",
    },
    {
      title: "Sentry: 트랜잭션 id wraparound 장애 (2015)",
      scenario:
        "트랜잭션 id 한계에 닿아 PostgreSQL이 쓰기를 멈췄습니다. Sentry는 그전까지 autovacuum_freeze_max_age를 너무 높게, vacuum 지연을 너무 크게 두었다고 적었습니다. 미국 업무 시간 대부분 동안 서비스가 내려갔고, 돌린 autovacuum 중 하나가 제대로 끝나지 않자 중요하지 않은 큰 테이블을 TRUNCATE해 복구했습니다. 이후 autovacuum_naptime을 15s로 줄이고 작업자를 6개로 늘리는 등 autovacuum을 더 공격적으로 설정했습니다.",
      sourceLabel: "Sentry Blog: Transaction ID Wraparound in Postgres",
      sourceUrl: "https://blog.sentry.io/transaction-id-wraparound-in-postgres/",
    },
    {
      title: "Amazon Aurora MySQL: History list length 경고 (문서 예시)",
      scenario:
        "History list length가 크게 늘면 경고합니다. 목록이 길면 쿼리와 종료가 느려집니다. 읽기든 쓰기든 오래 열린 트랜잭션과 많은 쓰기가 원인으로 꼽힙니다. AWS는 information_schema.innodb_trx로 긴 트랜잭션을 찾아 끝내고, 읽기 복제본도 확인하고, 목록이 줄기 전에는 메이저 버전 업그레이드처럼 종료가 필요한 작업을 시작하지 말라고 권합니다.",
      sourceLabel:
        "Amazon Aurora User Guide: The InnoDB history list length increased significantly",
      sourceUrl:
        "https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/proactive-insights.history-list.html",
    },
  ],
  alternatives: [
    {
      name: "2단계 잠금",
      reason:
        "이전 버전 대신 잠금으로 순서를 강제합니다. 읽기도 잠금을 잡아 쓰기와 서로 기다립니다. InnoDB는 일반 SELECT에 MVCC를, UPDATE와 잠금 읽기에 잠금을 함께 씁니다.",
    },
    {
      name: "스냅샷 격리",
      slug: "snapshot-isolation",
      reason:
        "MVCC 위에 만든 격리 수준입니다. 트랜잭션이 시작 시점 버전을 읽고, 같은 행을 함께 고치면 먼저 커밋한 쪽만 커밋합니다(first-committer-wins).",
    },
    {
      name: "트랜잭션 격리 수준",
      slug: "isolation-levels",
      reason:
        "두 DB는 대부분의 격리 수준을 MVCC 스냅샷으로 구현합니다. READ COMMITTED는 문장마다, REPEATABLE READ는 트랜잭션의 첫 읽기 때 스냅샷을 잡습니다.",
    },
    {
      name: "비관적 잠금",
      slug: "pessimistic-locking",
      reason:
        "읽고 고치기 충돌을 FOR UPDATE 잠금으로 막습니다. MVCC는 이 충돌을 막지 않습니다. InnoDB의 잠금 읽기는 스냅샷이 아니라 최신 커밋 행을 읽습니다.",
    },
  ],
};
