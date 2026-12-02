import type { Pattern } from "@/entities/pattern/model/pattern";

export const writeSkewPattern: Pattern = {
  slug: "write-skew",
  name: "Write Skew",
  nameKo: "쓰기 스큐",
  aliases: [
    "write skew anomaly",
    "A5B",
    "G2-item",
    "G2",
    "직렬화 이상",
    "serialization anomaly",
    "40001",
    "당직 의사",
  ],
  kind: "concept",
  category: "isolation-anomaly",
  summary: "두 트랜잭션이 같은 데이터를 읽고 각자 다른 행을 고쳐, 함께 지켜야 할 조건이 깨집니다",
  description:
    "두 트랜잭션이 같은 조건을 읽고, 각자 조건이 맞다고 판단해 서로 다른 행을 고칩니다. 같은 행을 고치지 않아 쓰기 충돌 없이 둘 다 커밋되지만, 두 변경을 합치면 조건이 깨집니다. PostgreSQL과 MySQL InnoDB 모두 READ COMMITTED와 REPEATABLE READ의 일반 SELECT로는 막지 못하고, SERIALIZABLE, 근거 행의 FOR UPDATE 잠금, 제약 조건으로 막습니다.",
  tags: ["PostgreSQL", "MySQL", "InnoDB", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/write-skew/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/write-skew/WriteSkewDemo").then((m) => m.WriteSkewDemo),
  loadStory: () =>
    import("@/entities/pattern/catalog/write-skew/WriteSkewStory").then((m) => m.WriteSkewStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/write-skew/WriteSkewThumbnail").then(
      (m) => m.WriteSkewThumbnail,
    ),
  sources: [
    {
      fileName: "writeSkew.ts",
      role: "TypeScript (node-postgres)",
      language: "typescript",
      load: () => import("@/snippets/write-skew/writeSkew.ts?raw"),
    },
    {
      fileName: "write_skew.go",
      role: "Go (database/sql)",
      language: "go",
      load: () => import("@/snippets/write-skew/write_skew.go?raw"),
    },
    {
      fileName: "postgresql.conf",
      role: "PostgreSQL (postgresql.conf)",
      language: "config",
      load: () => import("@/snippets/write-skew/postgresql.conf?raw"),
    },
  ],
};
