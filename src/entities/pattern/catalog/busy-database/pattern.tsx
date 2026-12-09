import type { Pattern } from "@/entities/pattern/model/pattern";

export const busyDatabasePattern: Pattern = {
  slug: "busy-database",
  name: "Busy Database",
  nameKo: "바쁜 데이터베이스",
  aliases: [
    "logic in database",
    "processing in the database",
    "stored procedure business logic",
    "DB 로직",
    "DB 과부하",
  ],
  kind: "antipattern",
  category: "ops-anti",
  summary: "처리를 DB에 몰아 DB가 병목이 됩니다",
  description:
    "결과 포맷, 문자열 조작, 저장 프로시저 속 비즈니스 로직처럼 DB 서버에 처리를 떠넘겨 DB가 데이터를 저장하고 읽는 대신 코드를 실행하는 데 많은 시간을 쓰는 안티패턴입니다. DB는 보통 여러 요청이 함께 쓰고 수평 확장이 어려운 자원이라 부하가 늘면 병목이 될 수 있습니다. Azure 아키텍처 센터는 그 처리를 애플리케이션 계층으로 옮기고 집계처럼 DB가 최적화된 일만 DB에 남기라고 권합니다. 한 머신의 SQLite 로컬 실행으로 같은 요청을 SQL에서 포맷할 때, 애플리케이션에서 포맷할 때, 모두 가져와 정렬할 때를 비교하고, 연결 하나의 모델로 DB가 요청마다 쓰는 시간이 처리량의 상한을 정하는 모습을 보여 줍니다.",
  tags: ["SQL", "SQLite", "TypeScript", "Go", "Azure SQL Database", "stored procedure"],
  loadGuide: () => import("@/entities/pattern/catalog/busy-database/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/busy-database/BusyDatabaseStory").then(
      (m) => m.BusyDatabaseStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/busy-database/BusyDatabaseThumbnail").then(
      (m) => m.BusyDatabaseThumbnail,
    ),
  sources: [
    {
      fileName: "orders.ts",
      role: "TypeScript (one request answered three ways on SQLite: formatted in SQL, formatted here from plain rows, and fetched whole and sorted here; the recorded runs ran it)",
      language: "typescript",
      load: () => import("@/snippets/busy-database/orders.ts?raw"),
    },
    {
      fileName: "orders.go",
      role: "Go (database/sql returns plain rows; Go builds the same JSON document the SQL builds, checked against fixture.json)",
      language: "go",
      load: () => import("@/snippets/busy-database/orders.go?raw"),
    },
    {
      fileName: "busy-database.sql",
      role: "SQL for SQLite 3.44 or later: the schema and the three queries; orders.test.ts checks with SQLite 3.53.4 (node:sqlite) that all three return the same document",
      language: "config",
      load: () => import("@/snippets/busy-database/busy-database.sql?raw"),
    },
  ],
};
