import type { Pattern } from "@/entities/pattern/model/pattern";

export const dirtyReadPattern: Pattern = {
  slug: "dirty-read",
  name: "Dirty Read",
  nameKo: "더티 리드",
  aliases: [
    "P1",
    "A1",
    "G1a",
    "aborted read",
    "uncommitted read",
    "READ UNCOMMITTED",
    "NOLOCK",
    "커밋 전 읽기",
  ],
  kind: "concept",
  category: "isolation-anomaly",
  summary: "다른 트랜잭션이 아직 커밋하지 않은 변경을 읽습니다",
  description:
    "한 트랜잭션이 고친 값을 다른 트랜잭션이 커밋이나 롤백 전에 읽습니다. 고친 쪽이 롤백하면 읽은 쪽은 존재한 적 없는 값을 근거로 움직인 셈입니다. ANSI 정의에서는 READ UNCOMMITTED에서만 허용됩니다. MySQL InnoDB의 READ UNCOMMITTED는 실제로 커밋 전 값을 읽고, PostgreSQL은 READ UNCOMMITTED도 READ COMMITTED처럼 동작해 더티 리드가 없습니다.",
  tags: ["PostgreSQL", "MySQL", "InnoDB", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/dirty-read/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/dirty-read/DirtyReadStory").then((m) => m.DirtyReadStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/dirty-read/DirtyReadThumbnail").then(
      (m) => m.DirtyReadThumbnail,
    ),
  sources: [
    {
      fileName: "dirtyRead.ts",
      role: "TypeScript (mysql2)",
      language: "typescript",
      load: () => import("@/snippets/dirty-read/dirtyRead.ts?raw"),
    },
    {
      fileName: "dirty_read.go",
      role: "Go (database/sql, MySQL)",
      language: "go",
      load: () => import("@/snippets/dirty-read/dirty_read.go?raw"),
    },
    {
      fileName: "read_uncommitted_sessions.sql",
      role: "MySQL (performance_schema)",
      language: "config",
      load: () => import("@/snippets/dirty-read/read_uncommitted_sessions.sql?raw"),
    },
  ],
};
