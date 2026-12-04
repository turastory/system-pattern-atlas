import type { Pattern } from "@/entities/pattern/model/pattern";

export const metadataLockPattern: Pattern = {
  slug: "metadata-lock",
  name: "Metadata Lock",
  nameKo: "메타데이터 잠금",
  aliases: [
    "MDL",
    "Waiting for table metadata lock",
    "ACCESS EXCLUSIVE",
    "AccessExclusiveLock",
    "lock_wait_timeout",
    "lock_timeout",
    "55P03",
    "performance_schema.metadata_locks",
    "MDL 대기",
  ],
  kind: "concept",
  category: "schema-change",
  summary:
    "테이블 구조를 쓰는 동안 바뀌지 않게 잡는 잠금이라 DDL이 열린 트랜잭션을 기다리면 뒤따르는 쿼리까지 막힙니다",
  description:
    "MySQL은 트랜잭션이 쓰는 테이블에 메타데이터 잠금을 잡고 트랜잭션이 끝날 때 놓습니다. ALTER TABLE은 배타적 메타데이터 잠금이 필요해, 테이블을 읽은 트랜잭션이 열려 있으면 기다립니다. 기다리는 배타 잠금 요청 뒤에 온 SELECT와 UPDATE도 함께 기다리므로, 열린 트랜잭션 하나가 테이블 전체를 멈춥니다. PostgreSQL에서는 대부분의 ALTER TABLE이 잡는 ACCESS EXCLUSIVE 잠금이 같은 줄을 만듭니다. DDL 세션에만 MySQL lock_wait_timeout이나 PostgreSQL lock_timeout을 짧게 두고 재시도합니다.",
  tags: ["MySQL", "InnoDB", "PostgreSQL", "TypeScript", "Go", "SQL"],
  loadGuide: () => import("@/entities/pattern/catalog/metadata-lock/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/metadata-lock/MetadataLockStory").then(
      (m) => m.MetadataLockStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/metadata-lock/MetadataLockThumbnail").then(
      (m) => m.MetadataLockThumbnail,
    ),
  sources: [
    {
      fileName: "ddlLockWait.ts",
      role: "TypeScript (mysql2)",
      language: "typescript",
      load: () => import("@/snippets/metadata-lock/ddlLockWait.ts?raw"),
    },
    {
      fileName: "metadata_lock.go",
      role: "Go (database/sql, PostgreSQL)",
      language: "go",
      load: () => import("@/snippets/metadata-lock/metadata_lock.go?raw"),
    },
    {
      fileName: "find-blockers.sql",
      role: "MySQL (finding the blocking session)",
      language: "config",
      load: () => import("@/snippets/metadata-lock/find-blockers.sql?raw"),
    },
  ],
};
