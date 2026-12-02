import type { Pattern } from "@/entities/pattern/model/pattern";

export const phantomReadPattern: Pattern = {
  slug: "phantom-read",
  name: "Phantom Read",
  nameKo: "팬텀 리드",
  aliases: [
    "phantom",
    "phantom row",
    "P3",
    "A3",
    "next-key lock",
    "range lock",
    "predicate read",
    "팬텀",
    "유령 읽기",
  ],
  kind: "concept",
  category: "isolation-anomaly",
  summary: "같은 조건으로 다시 조회했는데 다른 트랜잭션이 넣은 행이 새로 보입니다",
  description:
    "한 트랜잭션이 같은 조건으로 다시 조회했는데, 그사이 다른 트랜잭션이 커밋한 행 때문에 조건에 맞는 행의 집합이 달라집니다. READ COMMITTED에서는 PostgreSQL과 MySQL InnoDB 모두 허용합니다. REPEATABLE READ의 일반 조회는 두 DB 모두 스냅샷을 보지만, InnoDB의 잠금 읽기와 UPDATE는 최신 행을 봐서 앞의 SELECT가 못 본 행을 UPDATE가 고칠 수 있습니다. InnoDB는 잠근 범위의 삽입을 next-key 잠금으로 막고, PostgreSQL의 FOR UPDATE는 범위를 잠그지 않습니다.",
  tags: ["PostgreSQL", "MySQL", "InnoDB", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/phantom-read/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/phantom-read/PhantomReadDemo").then(
      (m) => m.PhantomReadDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/phantom-read/PhantomReadStory").then(
      (m) => m.PhantomReadStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/phantom-read/PhantomReadThumbnail").then(
      (m) => m.PhantomReadThumbnail,
    ),
  sources: [
    {
      fileName: "phantomRead.ts",
      role: "TypeScript (node-postgres)",
      language: "typescript",
      load: () => import("@/snippets/phantom-read/phantomRead.ts?raw"),
    },
    {
      fileName: "phantom_read.go",
      role: "Go (database/sql, MySQL)",
      language: "go",
      load: () => import("@/snippets/phantom-read/phantom_read.go?raw"),
    },
    {
      fileName: "my.cnf",
      role: "MySQL (my.cnf)",
      language: "config",
      load: () => import("@/snippets/phantom-read/my.cnf?raw"),
    },
  ],
};
