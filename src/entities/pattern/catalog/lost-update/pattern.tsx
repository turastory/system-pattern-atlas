import type { Pattern } from "@/entities/pattern/model/pattern";

export const lostUpdatePattern: Pattern = {
  slug: "lost-update",
  name: "Lost Update",
  nameKo: "갱신 손실",
  aliases: [
    "lost update",
    "P4",
    "read-modify-write",
    "read-modify-write race",
    "40001",
    "lock_version",
    "concurrent update",
    "동시 수정",
    "덮어쓰기",
  ],
  kind: "concept",
  category: "isolation-anomaly",
  summary: "두 트랜잭션이 같은 값을 읽고 각자 계산한 값을 써서, 한쪽 변경이 사라집니다",
  description:
    "두 트랜잭션이 같은 행을 읽고, 각자 읽은 값으로 계산한 결과를 씁니다. 나중 쓰기가 먼저 커밋된 변경을 덮어 한쪽 변경이 사라집니다. PostgreSQL과 MySQL InnoDB 모두 READ COMMITTED에서는 막지 못합니다. PostgreSQL REPEATABLE READ는 나중 쓰기를 직렬화 오류(40001)로 되돌리지만, InnoDB REPEATABLE READ는 감지하지 않습니다. 원자적 UPDATE, SELECT ... FOR UPDATE, 버전 비교로 막습니다.",
  tags: ["PostgreSQL", "MySQL", "InnoDB", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/lost-update/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/lost-update/LostUpdateDemo").then((m) => m.LostUpdateDemo),
  loadStory: () =>
    import("@/entities/pattern/catalog/lost-update/LostUpdateStory").then((m) => m.LostUpdateStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/lost-update/LostUpdateThumbnail").then(
      (m) => m.LostUpdateThumbnail,
    ),
  sources: [
    {
      fileName: "lostUpdate.ts",
      role: "TypeScript (node-postgres)",
      language: "typescript",
      load: () => import("@/snippets/lost-update/lostUpdate.ts?raw"),
    },
    {
      fileName: "lost_update.go",
      role: "Go (database/sql, MySQL)",
      language: "go",
      load: () => import("@/snippets/lost-update/lost_update.go?raw"),
    },
    {
      fileName: "postgresql.conf",
      role: "PostgreSQL (postgresql.conf)",
      language: "config",
      load: () => import("@/snippets/lost-update/postgresql.conf?raw"),
    },
  ],
};
