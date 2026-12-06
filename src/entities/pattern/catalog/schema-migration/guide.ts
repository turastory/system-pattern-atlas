import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/schema-migration.tsv
// 수치는 research/verify/schema-migration에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12와 mysql:8.4.13 기본 설정, 호스트 Node 24 클라이언트,
// orders 100만 행에 초당 200건).
export const guide: PatternGuide = {
  origin:
    "Pramod Sadalage와 Martin Fowler는 2003년에 처음 쓰고 2016년에 다시 쓴 글 Evolutionary Database Design에서 DB 변경을 순번 붙은 마이그레이션 스크립트로 버전 관리하고, changelog 테이블로 적용 내역을 추적하는 방식을 정리했습니다.",
  whenToUse: [
    "여러 환경의 스키마를 같은 순서로 맞춰야 할 때. Sadalage와 Fowler는 모든 DB 변경을 버전 관리하는 스크립트로 두고 순번으로 적용 순서를 지키라고 합니다. Flyway도 버전 마이그레이션을 대상 DB마다 순서대로 정확히 한 번 적용합니다.",
    "DB마다 어디까지 바뀌었는지 알아야 할 때. 마이그레이션 프레임워크는 changelog 테이블에 적용한 버전을 남기고 실행할 때마다 갱신합니다. Rails는 schema_migrations 테이블의 version 컬럼으로 실행할 마이그레이션을 정합니다.",
    "적용한 파일이 나중에 바뀌는 것을 막아야 할 때. Flyway는 적용한 파일의 체크섬이 기록과 다르면 validate에서 오류를 냅니다. 기록한 로컬 실행에서 이미 적용한 V1의 varchar(200)을 varchar(320)으로 고치자 migrate.ts가 checksum mismatch V1으로 실행을 거부했습니다.",
  ],
  whenNotToUse: [
    "테이블을 다시 쓰는 DDL을 그대로 내보낼 때. PostgreSQL에서 휘발성 기본값 컬럼 추가와 타입 변경은 테이블과 인덱스를 통째로 다시 씁니다. 기록한 로컬 실행에서 ALTER COLUMN TYPE bigint는 1,295ms 걸렸고 그동안 요청 237건이 100ms를 넘었습니다. strong_migrations는 휘발성 기본값 컬럼을 기본값 없이 더한 뒤 기본값을 바꾸라고 합니다.",
    "긴 트랜잭션이 도는 테이블에 잠금 대기 상한 없이 DDL을 걸 때. 기다리는 ALTER 뒤에 그 테이블의 모든 쿼리가 줄을 섭니다. GoCardless는 이렇게 약 15초 동안 API가 멈췄습니다. 기록한 로컬 실행에서 3초 동안 열린 트랜잭션 뒤의 ADD COLUMN이 2,503ms를 기다렸고, 가장 느린 요청은 2,500ms였습니다.",
    "옛 버전 앱이 아직 쓰는 컬럼을 지우거나 이름을 바꿀 때. 마이그레이션 하나로는 배포 중에 함께 도는 두 버전을 모두 맞출 수 없습니다. GitLab은 기존 버전이 쓰는 컬럼의 삭제를 새 버전을 배포한 뒤의 post-deployment migration으로 미룹니다.",
    "DDL이 트랜잭션이 아닌 DB에서 한 파일에 DDL을 여럿 넣을 때. MySQL 8.4의 DDL은 현재 트랜잭션을 암묵적으로 커밋하므로 중간에 실패하면 앞의 DDL만 남습니다. 기록한 로컬 실행에서 MySQL은 장부에 V3가 없는데 plan 컬럼이 남았고, 고친 V3는 Duplicate column name으로 실패했습니다.",
  ],
  cases: [
    {
      title: "Flyway: 버전 마이그레이션과 schema history 테이블",
      scenario:
        "파일마다 버전, 설명, 체크섬이 있고 대상 DB에 순서대로 한 번씩 적용합니다. schema history 테이블에 체크섬과 성공 여부를 남기고, 적용한 파일이 바뀌면 validate가 오류를 냅니다. 기본으로 마이그레이션마다 트랜잭션 하나로 감싸고, 실패하면 가능할 때 롤백합니다.",
      sourceLabel: "Redgate Flyway docs: Versioned migrations",
      sourceUrl: "https://documentation.red-gate.com/fd/versioned-migrations-273973333.html",
    },
    {
      title: "Rails: schema_migrations와 DDL 트랜잭션",
      scenario:
        "실행한 마이그레이션의 버전을 schema_migrations 테이블에 넣고, 이 기록으로 실행할 마이그레이션을 정합니다. DDL 트랜잭션을 지원하는 DB에서는 마이그레이션마다 트랜잭션으로 감싸고, 지원하지 않는 DB에서 실패하면 성공한 부분을 손으로 되돌려야 합니다.",
      sourceLabel: "Rails Guides: Active Record Migrations",
      sourceUrl: "https://guides.rubyonrails.org/active_record_migrations.html",
    },
    {
      title: "golang-migrate: 실패한 버전의 dirty 표시",
      scenario:
        "마이그레이션을 실행하기 전에 dirty 플래그를 세웁니다. 실패하면 dirty 상태가 남아 그 위에 다른 마이그레이션을 실행하지 못하고, 사람이 오류를 고친 뒤 기대하는 버전으로 force해야 합니다.",
      sourceLabel: "golang-migrate: FAQ (GitHub)",
      sourceUrl: "https://github.com/golang-migrate/migrate/blob/master/FAQ.md",
    },
    {
      title: "GitLab: 배포 뒤에 도는 post-deployment migration",
      scenario:
        "배포 중에는 SKIP_POST_DEPLOYMENT_MIGRATIONS로 일부 마이그레이션을 건너뛰고, 새 버전을 배포한 뒤 다시 db:migrate를 돌립니다. 기존 버전이 실행 중에 아직 쓰는 컬럼의 삭제 같은 변경을 이 단계에 둡니다.",
      sourceLabel: "GitLab Docs: Post deployment migrations",
      sourceUrl: "https://docs.gitlab.com/development/database/post_deployment_migrations/",
    },
    {
      title: "GoCardless: 잠금 대기로 멈춘 API",
      scenario:
        "외래 키를 더하는 마이그레이션이 많이 쓰는 테이블의 AccessExclusive 잠금을 오래 도는 읽기 뒤에서 기다렸습니다. 그 뒤로 일반 쿼리가 줄을 서 약 15초 동안 API가 멈췄고, ALTER 자체는 수백 ms였습니다. 마이그레이션에 앱이 견딜 수 있는 만큼의 lock_timeout을 두라고 권합니다.",
      sourceLabel: "GoCardless Blog: Zero-downtime Postgres migrations, the hard parts",
      sourceUrl: "https://gocardless.com/blog/zero-downtime-postgres-migrations-the-hard-parts/",
    },
  ],
  alternatives: [
    {
      name: "확장 후 축소",
      slug: "expand-contract",
      reason:
        "옛 앱이 깨지는 변경을 마이그레이션 여러 개로 나눕니다. 새 구조를 더하고 옮긴 뒤 옛 구조를 지워, 배포 중에 함께 도는 두 버전이 모두 동작합니다.",
    },
    {
      name: "온라인 DDL",
      slug: "online-ddl",
      reason:
        "마이그레이션의 DDL을 테이블을 오래 잠그지 않고 적용하는 방법입니다. 큰 테이블의 마이그레이션은 잠금을 줄이려고 온라인 DDL 도구로 적용합니다.",
    },
    {
      name: "메타데이터 잠금",
      slug: "metadata-lock",
      reason:
        "MySQL에서 DDL이 열린 트랜잭션을 기다리며 뒤의 쿼리를 막는 현상입니다. 이 페이지의 PostgreSQL 잠금 대기열과 같은 문제를 MySQL 쪽에서 다룹니다.",
    },
  ],
};
