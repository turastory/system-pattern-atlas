import type { Pattern } from "@/entities/pattern/model/pattern";

export const sharedDatabasePattern: Pattern = {
  slug: "shared-database",
  name: "Shared Database",
  nameKo: "공유 데이터베이스",
  aliases: [
    "integration database",
    "shared schema",
    "database integration",
    "통합 데이터베이스",
    "공유 DB",
    "공유 스키마",
  ],
  kind: "antipattern",
  category: "distributed-anti",
  summary: "여러 서비스가 같은 테이블을 직접 읽고 써 한쪽의 스키마 변경이 다른 서비스를 깨뜨립니다",
  description:
    "여러 서비스가 주인 서비스에게 묻지 않고 DB 하나의 테이블을 직접 읽고 씁니다. 한 팀의 스키마 변경은 그 테이블을 읽는 모든 팀과 협상해야 하고, 실행 중에는 DB의 잠금과 자원을 나눠 씁니다. 직접 만든 세 팀 스키마로 머신 한 대에서 실행한 SQLite 기록이 열 이름 변경으로 깨지는 다른 팀 질의, 오류 없이 다른 행을 돌려주는 타입 변경, 한 팀의 트랜잭션 동안 막히는 다른 테이블 쓰기를 API 뒤의 서비스별 DB와 나란히 보여 줍니다.",
  tags: ["SQLite", "TypeScript", "Go", "schema migration"],
  loadGuide: () => import("@/entities/pattern/catalog/shared-database/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/shared-database/SharedDatabaseStory").then(
      (m) => m.SharedDatabaseStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/shared-database/SharedDatabaseThumbnail").then(
      (m) => m.SharedDatabaseThumbnail,
    ),
  sources: [
    {
      fileName: "customerApi.ts",
      role: "TypeScript (database per service: the customer service answers through an API and changes its own SQL; sharedSchema.test.ts runs it on SQLite)",
      language: "typescript",
      load: () => import("@/snippets/shared-database/customerApi.ts?raw"),
    },
    {
      fileName: "domains.go",
      role: "Go (a schema domain linter that lists queries using another team's tables)",
      language: "go",
      load: () => import("@/snippets/shared-database/domains.go?raw"),
    },
    {
      fileName: "shared-schema.sql",
      role: "SQL for SQLite: one schema, three teams' queries and two migrations; sharedSchema.test.ts runs them with SQLite 3.53.4 (node:sqlite)",
      language: "config",
      load: () => import("@/snippets/shared-database/shared-schema.sql?raw"),
    },
  ],
};
