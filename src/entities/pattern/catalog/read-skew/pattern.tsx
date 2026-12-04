import type { Pattern } from "@/entities/pattern/model/pattern";

export const readSkewPattern: Pattern = {
  slug: "read-skew",
  name: "Read Skew",
  nameKo: "읽기 스큐",
  aliases: ["A5A", "G-single", "inconsistent read", "consistent read"],
  kind: "concept",
  category: "isolation-anomaly",
  summary:
    "연관된 두 값을 나눠 읽는 사이 다른 트랜잭션이 둘을 함께 고쳐, 앞뒤가 맞지 않는 조합을 봅니다",
  description:
    "한 트랜잭션이 x를 읽은 뒤 다른 트랜잭션이 x와 y를 함께 고쳐 커밋하고, 그다음 y를 읽으면 어느 커밋 상태와도 맞지 않는 조합을 봅니다. PostgreSQL과 MySQL InnoDB 모두 READ COMMITTED에서 일어나고, 트랜잭션 하나를 스냅샷 하나로 읽는 REPEATABLE READ에서는 일어나지 않습니다. InnoDB REPEATABLE READ에서도 FOR SHARE 같은 잠금 읽기를 섞으면 최신 행을 읽어 다시 일어납니다.",
  tags: ["PostgreSQL", "MySQL", "InnoDB", "TypeScript", "Go", "SQL"],
  loadGuide: () => import("@/entities/pattern/catalog/read-skew/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/read-skew/ReadSkewStory").then((m) => m.ReadSkewStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/read-skew/ReadSkewThumbnail").then(
      (m) => m.ReadSkewThumbnail,
    ),
  sources: [
    {
      fileName: "readSkew.ts",
      role: "TypeScript (node-postgres)",
      language: "typescript",
      load: () => import("@/snippets/read-skew/readSkew.ts?raw"),
    },
    {
      fileName: "read_skew.go",
      role: "Go (database/sql)",
      language: "go",
      load: () => import("@/snippets/read-skew/read_skew.go?raw"),
    },
    {
      fileName: "read_skew.sql",
      role: "SQL (PostgreSQL, MySQL)",
      language: "config",
      load: () => import("@/snippets/read-skew/read_skew.sql?raw"),
    },
  ],
};
