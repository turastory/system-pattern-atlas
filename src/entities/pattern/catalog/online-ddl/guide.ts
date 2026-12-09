import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/online-ddl.tsv
// DB 동작은 research/verify/online-ddl/results.tsv와 verify-snippets.log의 실제 실행 결과입니다 (mysql:8.4.13, postgres:17.12, pt-online-schema-change 3.7.2).
export const guide: PatternGuide = {
  whenToUse: [
    "서비스 중인 MySQL 테이블에 인덱스나 컬럼을 추가할 때. ALGORITHM과 LOCK을 명시하면 MySQL은 그 방식으로 할 수 없는 변경을 실행하지 않고 오류로 거부합니다. 실행 결과 INSTANT 인덱스 추가는 ERROR 1845, INPLACE 컬럼 타입 변경은 ERROR 1846으로 거부됐고, 테이블은 그대로였습니다.",
    "DDL이 테이블을 다시 쓰는지 미리 알고 싶을 때. MySQL 문서는 rows affected가 0이면 테이블을 복사하지 않았고, 0이 아니면 다시 만든 것이라고 설명합니다. 실행 결과 COPY 인덱스 추가는 affected 3000000, INSTANT 컬럼 추가는 affected 0이었습니다. 운영 테이블과 같은 구조의 작은 복제본에서 먼저 실행해 확인합니다.",
    "PostgreSQL 운영 테이블에 인덱스를 만들 때. 일반 CREATE INDEX는 빌드가 끝날 때까지 쓰기를 막습니다. 실행 결과 300만 행에서 UPDATE가 1030ms 기다렸고, CREATE INDEX CONCURRENTLY에서는 54ms에 끝났습니다.",
    "컬럼 타입 변경처럼 테이블을 다시 써야 하는 변경을 큰 테이블에 할 때. MySQL은 ALGORITHM=COPY로 쓰기를 막고 복사하고, PostgreSQL의 ALTER COLUMN TYPE은 ACCESS EXCLUSIVE 잠금으로 테이블을 다시 씁니다. 실행 결과 UPDATE가 각각 2836ms와 1557ms 기다렸습니다. gh-ost나 pt-online-schema-change로 그림자 테이블에 나눠 복사하면 쓰기가 계속됩니다.",
  ],
  whenNotToUse: [
    "테이블을 읽은 긴 트랜잭션이 열려 있을 때. 온라인 DDL도 끝(커밋 단계)에 배타적 메타데이터 잠금을 잠깐 잡고, 변경에 따라 시작에도 잡습니다. 이 잠금은 그 트랜잭션이 끝날 때까지 기다리고, 그동안 뒤에 온 쿼리도 막힙니다. 시험용으로 lock_wait_timeout 2초와 트리거 생성 3회 시도를 준 pt-online-schema-change(기본값은 60초, 10회)는 트리거를 만들 때 같은 잠금을 기다리다 10538ms 뒤 종료 코드 12로 끝났습니다. 먼저 긴 트랜잭션을 확인하고, DDL 세션에 짧은 잠금 대기 시간을 둡니다.",
    "CREATE INDEX CONCURRENTLY를 트랜잭션 안에서 실행할 때. PostgreSQL은 트랜잭션 블록 안에서 이 명령을 거부합니다(SQLSTATE 25001). 마이그레이션 도구가 문장을 트랜잭션으로 감싸면 이 문장만 트랜잭션 밖에서 실행되게 합니다.",
    "CREATE INDEX CONCURRENTLY가 실패한 뒤 그대로 둘 때. 유일성 위반 같은 문제로 실패하면 INVALID 인덱스가 남습니다. 조회에는 쓰이지 않지만 쓰기 비용은 계속 듭니다. 실행 결과 23505로 실패한 뒤 valid=false 인덱스가 남았고, DROP INDEX CONCURRENTLY로 지웠습니다.",
    "트리거가 있는 테이블에 pt-online-schema-change를 쓸 때. 문서는 트리거가 이미 정의된 테이블에서는 동작하지 않는다고 설명합니다. gh-ost는 트리거 대신 binlog를 읽습니다.",
  ],
  cases: [
    {
      title: "GitHub: 트리거 없이 binlog로 따라가는 gh-ost",
      scenario:
        "GitHub은 트리거 없이 binlog를 읽는 gh-ost를 만들었습니다. 트리거 기반 도구가 운영에서 거의 또는 완전한 잠금 정체를 일으켰고, 행 복사는 멈춰도 트리거는 멈출 수 없다고 설명합니다. gh-ost는 복제본처럼 접속해 binary log를 읽고, 그림자 테이블에 행 복사와 변경 적용을 한 연결로 씁니다. heartbeat로 복제 지연을 보고 쓰기를 멈추며, 교체 시점은 운영자가 미룰 수 있습니다.",
      sourceLabel: "GitHub Blog: gh-ost: GitHub's online migration tool for MySQL (2016)",
      sourceUrl:
        "https://blog.github.com/news-insights/company-news/gh-ost-github-s-online-migration-tool-for-mysql/",
    },
    {
      title: "pt-online-schema-change: 트리거와 RENAME TABLE로 교체",
      scenario:
        "빈 복제 테이블을 만들어 구조를 바꾸고, 행을 작은 묶음으로 복사합니다. 그동안 원래 테이블의 트리거가 새 테이블의 행을 갱신하고, 끝나면 원자적 RENAME TABLE로 두 테이블을 바꿉니다. 자기 세션에 lock_wait_timeout=60, innodb_lock_wait_timeout=1을 두어 잠금 경합에서 다른 트랜잭션보다 도구가 먼저 실패하기 쉽게 합니다.",
      sourceLabel: "Percona Toolkit Docs: pt-online-schema-change",
      sourceUrl: "https://docs.percona.com/percona-toolkit/pt-online-schema-change.html",
    },
    {
      title: "MySQL 문서: rows affected로 테이블 복사 여부 확인 (문서 예시)",
      scenario:
        "rows affected가 0이 아니면 테이블을 다시 만든 것입니다. 문서 예시에서 컬럼 타입 변경은 Query OK, 1671168 rows affected (1 min 35.54 sec)를 돌려주고, 0 rows affected면 복사하지 않은 것입니다. 문서는 운영 테이블을 복제해 표본 데이터로 먼저 DDL을 실행해 보라고 권합니다.",
      sourceLabel: "MySQL 8.4 Reference Manual: Online DDL Performance and Concurrency",
      sourceUrl: "https://dev.mysql.com/doc/refman/8.4/en/innodb-online-ddl-performance.html",
    },
    {
      title: "PostgreSQL 문서: 실패한 CONCURRENTLY 빌드 복구 (문서 예시)",
      scenario:
        "실패한 CONCURRENTLY 빌드는 invalid 인덱스를 남깁니다. CREATE INDEX CONCURRENTLY가 교착 상태나 유일성 위반으로 실패하면 남은 인덱스는 조회에 쓰이지 않지만 갱신 비용은 듭니다. 문서가 권하는 복구는 인덱스를 지우고 CREATE INDEX CONCURRENTLY를 다시 실행하는 것이고, REINDEX INDEX CONCURRENTLY로 다시 만들 수도 있습니다.",
      sourceLabel: "PostgreSQL 17 Documentation: CREATE INDEX, Building Indexes Concurrently",
      sourceUrl: "https://www.postgresql.org/docs/17/sql-createindex.html",
    },
  ],
  alternatives: [
    {
      name: "메타데이터 잠금",
      slug: "metadata-lock",
      reason:
        "온라인 DDL이 끝내 피하지 못하는 대기입니다. 끝의 짧은 배타 잠금이 긴 트랜잭션 뒤에서 기다리면 테이블의 모든 쿼리가 그 뒤에 섭니다.",
    },
    {
      name: "변경 데이터 캡처",
      slug: "change-data-capture",
      reason:
        "gh-ost가 쓰는 방식입니다. binlog를 읽어 그림자 테이블에 변경을 따라 적용하므로 트리거가 필요 없습니다.",
    },
    {
      name: "스키마 마이그레이션",
      slug: "schema-migration",
      reason:
        "온라인 DDL을 배포하는 절차입니다. GitHub은 하루에 여러 번 스키마를 바꾸고, 사용자 영향을 줄이려고 온라인 스키마 변경 도구로 적용합니다.",
    },
    {
      name: "복제 지연",
      slug: "replication-lag",
      reason:
        "MySQL 온라인 DDL은 복제본에 복제 지연을 만듭니다. GitHub은 복제 스트림이 ALTER를 직렬화해 지연이 생긴다고 설명합니다. gh-ost와 pt-online-schema-change는 복제 지연을 보고 복사를 멈춥니다.",
    },
  ],
};
