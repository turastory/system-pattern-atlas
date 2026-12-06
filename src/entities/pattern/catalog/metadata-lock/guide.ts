import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/metadata-lock.tsv
// DB 동작은 research/verify/metadata-lock/results.tsv와 verify-snippets.log의 실제 실행 결과입니다 (mysql:8.4.13, postgres:17.12).
export const guide: PatternGuide = {
  whenToUse: [
    "운영 중인 테이블에 ALTER TABLE을 실행할 때. MySQL의 ALTER TABLE은 배타적 메타데이터 잠금이 필요하고, PostgreSQL의 ALTER TABLE은 대부분 ACCESS EXCLUSIVE 잠금을 잡습니다. 그 테이블을 읽거나 쓴 트랜잭션이 열려 있으면 그 트랜잭션이 끝날 때까지 기다립니다.",
    "ALTER 하나에 테이블의 모든 쿼리가 멈췄을 때. 기다리는 DDL 뒤에 온 SELECT와 UPDATE도 그 뒤에서 기다립니다. 실행 결과 MySQL 8.4.13과 PostgreSQL 17.12 모두 열린 트랜잭션 하나 때문에 ALTER, SELECT, UPDATE가 2.1초에서 2.7초를 함께 기다렸고, 그 트랜잭션의 COMMIT 직후 모두 끝났습니다.",
    "processlist에 메타데이터 잠금 대기가 보일 때. MySQL은 메타데이터 잠금을 기다리는 세션의 상태를 Waiting for table metadata lock으로 보여 줍니다. performance_schema.metadata_locks에서 GRANTED 잠금을 쥔 세션이 원인입니다. PostgreSQL에서는 pg_stat_activity의 wait_event가 Lock/relation이고, pg_blocking_pids()가 막는 세션을 돌려줍니다.",
    "온라인 DDL 도구로 스키마를 바꿀 때. ALGORITHM=INPLACE, LOCK=NONE도 끝(커밋 단계)에 배타적 메타데이터 잠금을 잠깐 잡습니다. 실행 결과 인덱스 빌드는 약 1.3초에 끝났지만, 빌드 중에 테이블을 읽은 트랜잭션이 커밋할 때까지 ALTER가 끝에서 기다렸습니다. pt-online-schema-change도 트리거를 만들 때 같은 잠금을 기다려, 열린 트랜잭션 하나 때문에 변경 없이 종료했습니다.",
  ],
  whenNotToUse: [
    "행 잠금을 기다릴 때. 이것은 InnoDB 행 잠금 대기이고 innodb_lock_wait_timeout(기본 50초)이 적용됩니다. lock_wait_timeout은 메타데이터 잠금을 얻는 시도에 적용됩니다. 두 시간 초과 모두 ERROR 1205로 끝나므로, 기다린 문장과 processlist 상태로 구분합니다.",
    "CREATE INDEX CONCURRENTLY가 오래 걸릴 때. PostgreSQL에서 이 명령은 SHARE UPDATE EXCLUSIVE 잠금을 잡아 읽기와 쓰기를 막지 않습니다. 대신 인덱스를 쓰거나 바꿀 수 있는 기존 트랜잭션이 끝나기를 기다립니다. 실행 결과 REPEATABLE READ 트랜잭션이 열려 있는 동안 wait_event Lock/virtualxid로 기다렸고, 그 트랜잭션의 COMMIT 직후 끝났습니다.",
    "서버 전체에 lock_timeout을 둘 때. PostgreSQL 문서는 모든 세션에 적용되므로 postgresql.conf에 두지 말라고 합니다. DDL을 실행하는 세션이나 트랜잭션에만 SET 또는 SET LOCAL로 둡니다.",
  ],
  cases: [
    {
      title: "GoCardless: 외래 키 추가가 긴 읽기 뒤에서 기다림",
      scenario:
        "외래 키 마이그레이션이 긴 읽기 뒤에서 기다리다 API를 멈췄습니다. 외래 키를 다시 만드는 마이그레이션이 참조 대상 테이블에 AccessExclusive 잠금을 요청했고, 그 테이블의 긴 읽기 쿼리 뒤에서 기다렸습니다. 그동안 뒤의 쿼리가 모두 막혀 API 요청이 약 15초 동안 시간 초과됐습니다. ALTER 자체는 빨랐고, 지연은 잠금 대기에서 왔습니다. 마이그레이션에 lock_timeout을 두라고 권합니다.",
      sourceLabel: "GoCardless Engineering: Zero-downtime Postgres migrations, the hard parts",
      sourceUrl: "https://gocardless.com/blog/zero-downtime-postgres-migrations-the-hard-parts/",
    },
    {
      title: "GitLab: 잠금을 짧게 기다리고 재시도하는 마이그레이션",
      scenario:
        "GitLab은 짧은 lock_timeout으로 잠금을 재시도합니다. 컬럼 추가에 필요한 AccessExclusiveLock이 대기열에서 기다리면 그 테이블의 다른 쿼리도 막습니다. with_lock_retries는 매번 정한 lock_timeout을 두고, 시간 초과가 나면 잠시 쉬었다가 다시 실행합니다. 50번째 재시도 뒤에는 lock_timeout 없이 실행합니다.",
      sourceLabel:
        "GitLab Docs: Migration style guide, Retry mechanism when acquiring database locks",
      sourceUrl:
        "https://docs.gitlab.com/development/migration_style_guide/#retry-mechanism-when-acquiring-database-locks",
    },
    {
      title: "pt-online-schema-change: 자기 세션의 잠금 대기를 짧게",
      scenario:
        "pt-online-schema-change는 자기 잠금 대기를 짧게 둡니다. 자기 세션에 innodb_lock_wait_timeout=1과 lock_wait_timeout=60을 둡니다. 잠금 경합에서 다른 트랜잭션보다 도구가 먼저 실패하기 쉽게 하려는 설정입니다.",
      sourceLabel: "Percona Toolkit Docs: pt-online-schema-change",
      sourceUrl: "https://docs.percona.com/percona-toolkit/pt-online-schema-change.html",
    },
    {
      title: "MySQL 문서: 온라인 DDL 뒤에서 막히는 SELECT (문서 예시)",
      scenario:
        "세션 1이 트랜잭션에서 t1을 읽고 열어 둡니다. 세션 2의 ALTER TABLE t1 ... ALGORITHM=INPLACE, LOCK=NONE은 세션 1을 기다리고, 세션 3의 SELECT는 세션 2가 요청한 배타 잠금 때문에 막힙니다. 두 세션 모두 Waiting for table metadata lock으로 보입니다.",
      sourceLabel: "MySQL 8.4 Reference Manual: Online DDL Performance and Concurrency",
      sourceUrl: "https://dev.mysql.com/doc/refman/8.4/en/innodb-online-ddl-performance.html",
    },
  ],
  alternatives: [
    {
      name: "온라인 DDL",
      slug: "online-ddl",
      reason:
        "변경 대부분을 잠금 없이 하는 방법입니다. 끝의 짧은 배타적 메타데이터 잠금은 남아 긴 트랜잭션이 있으면 기다립니다.",
    },
    {
      name: "커넥션 풀 고갈",
      slug: "connection-pool-exhaustion",
      reason:
        "메타데이터 잠금 대기가 만드는 장애입니다. 줄 선 쿼리가 커넥션을 쥔 채 기다려 새 요청이 쓸 커넥션이 남지 않습니다. Percona는 pt-online-schema-change의 RENAME TABLE이 열린 트랜잭션을 기다리는 동안 스레드가 그 뒤에 쌓여 max_connections 한도에 닿은 사례를 보고했습니다.",
    },
    {
      name: "스키마 마이그레이션",
      slug: "schema-migration",
      reason:
        "DDL을 실행하는 도구에 대책을 넣습니다. 마이그레이션 세션에만 짧은 잠금 대기 시간을 두고 재시도합니다.",
    },
  ],
};
