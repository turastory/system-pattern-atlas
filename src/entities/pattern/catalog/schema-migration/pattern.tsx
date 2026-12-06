import type { Pattern } from "@/entities/pattern/model/pattern";

export const schemaMigrationPattern: Pattern = {
  slug: "schema-migration",
  name: "Schema Migration",
  nameKo: "스키마 마이그레이션",
  aliases: [
    "versioned migration",
    "database migration",
    "Flyway",
    "Liquibase",
    "schema_migrations",
    "golang-migrate",
    "버전 관리 마이그레이션",
    "DB 마이그레이션",
  ],
  kind: "concept",
  category: "migration",
  summary: "스키마 변경을 번호 붙은 스크립트로 버전 관리하고 순서대로 적용합니다",
  description:
    "DB 스키마 변경을 번호 붙은 스크립트로 버전 관리하고, 환경마다 순서대로 한 번씩 적용하는 방식입니다. 실행기는 장부 테이블에 적용한 버전과 체크섬을 남겨 다음 실행에서 남은 파일만 적용하고, 적용한 파일이 바뀌면 거부합니다. PostgreSQL은 DDL을 트랜잭션으로 되돌릴 수 있지만 MySQL의 DDL은 암묵적으로 커밋됩니다. 운영 중인 테이블에서는 테이블 재작성과 잠금 대기가 요청을 멈출 수 있어, lock_timeout과 CONCURRENTLY 같은 방법으로 DDL을 겁니다.",
  tags: ["PostgreSQL", "MySQL", "Flyway", "Rails", "golang-migrate", "TypeScript", "Go", "SQL"],
  loadGuide: () => import("@/entities/pattern/catalog/schema-migration/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/schema-migration/SchemaMigrationStory").then(
      (m) => m.SchemaMigrationStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/schema-migration/SchemaMigrationThumbnail").then(
      (m) => m.SchemaMigrationThumbnail,
    ),
  sources: [
    {
      fileName: "migrate.ts",
      role: "TypeScript (a versioned migration runner with a ledger and checksums; the recorded runs ran it on PostgreSQL and MySQL)",
      language: "typescript",
      load: () => import("@/snippets/schema-migration/migrate.ts?raw"),
    },
    {
      fileName: "migrate.go",
      role: "Go (reading V<version>__<name>.sql files and planning what is left to apply, refusing edited or out-of-order files)",
      language: "go",
      load: () => import("@/snippets/schema-migration/migrate.go?raw"),
    },
    {
      fileName: "migration.sql",
      role: "PostgreSQL 17 SQL the recorded runs ran with psql (lock_timeout, a default without a rewrite, CONCURRENTLY, NOT NULL through a NOT VALID check)",
      language: "config",
      load: () => import("@/snippets/schema-migration/migration.sql?raw"),
    },
  ],
};
