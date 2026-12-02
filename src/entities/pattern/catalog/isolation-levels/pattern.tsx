import type { Pattern } from "@/entities/pattern/model/pattern";

export const isolationLevelsPattern: Pattern = {
  slug: "isolation-levels",
  name: "Transaction Isolation Levels",
  nameKo: "트랜잭션 격리 수준",
  aliases: [
    "isolation level",
    "격리 수준",
    "READ UNCOMMITTED",
    "READ COMMITTED",
    "REPEATABLE READ",
    "SERIALIZABLE",
    "ANSI SQL-92",
    "transaction_isolation",
    "default_transaction_isolation",
    "SET TRANSACTION ISOLATION LEVEL",
    "PL-2.99",
    "Adya",
  ],
  kind: "concept",
  category: "isolation-anomaly",
  summary: "동시에 도는 트랜잭션이 서로의 변경을 얼마나 보는지 정하는 네 단계",
  description:
    "SQL 표준은 READ UNCOMMITTED, READ COMMITTED, REPEATABLE READ, SERIALIZABLE 네 수준을 더티 리드, 반복 불가능한 읽기, 팬텀이 일어나도 되는지로 정의합니다. 같은 이름이라도 제품마다 보장이 다릅니다. PostgreSQL REPEATABLE READ는 스냅샷 격리이고 SERIALIZABLE은 SSI입니다. MySQL InnoDB REPEATABLE READ는 일반 SELECT만 스냅샷으로 읽어 갱신 손실과 쓰기 스큐를 막지 못합니다. 기본값은 PostgreSQL이 READ COMMITTED, InnoDB가 REPEATABLE READ입니다.",
  tags: ["PostgreSQL", "MySQL", "InnoDB", "SQL", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/isolation-levels/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/isolation-levels/IsolationLevelsDemo").then(
      (m) => m.IsolationLevelsDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/isolation-levels/IsolationLevelsStory").then(
      (m) => m.IsolationLevelsStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/isolation-levels/IsolationLevelsThumbnail").then(
      (m) => m.IsolationLevelsThumbnail,
    ),
  sources: [
    {
      fileName: "isolationLevels.ts",
      role: "TypeScript (node-postgres, mysql2)",
      language: "typescript",
      load: () => import("@/snippets/isolation-levels/isolationLevels.ts?raw"),
    },
    {
      fileName: "isolation_levels.go",
      role: "Go (database/sql)",
      language: "go",
      load: () => import("@/snippets/isolation-levels/isolation_levels.go?raw"),
    },
    {
      fileName: "my.cnf",
      role: "MySQL (my.cnf)",
      language: "config",
      load: () => import("@/snippets/isolation-levels/my.cnf?raw"),
    },
  ],
};
