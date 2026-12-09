import type { Pattern } from "@/entities/pattern/model/pattern";

export const extraneousFetchingPattern: Pattern = {
  slug: "extraneous-fetching",
  name: "Extraneous Fetching",
  nameKo: "불필요한 데이터 조회",
  aliases: ["over-fetching", "SELECT *", "client-side filtering", "과다 조회", "오버페칭"],
  kind: "antipattern",
  category: "distributed-anti",
  summary:
    "필요한 것보다 많은 행과 열을 가져와 애플리케이션에서 거르고 집계해 I/O와 지연이 늘어납니다",
  description:
    "SELECT *로 모든 열을 가져오거나, 모든 행을 가져와 애플리케이션 메모리에서 거르고 합하는 것처럼 작업에 필요한 것보다 많은 데이터를 가져와 I/O 부담이 늘고 응답성이 떨어지는 안티패턴입니다. Azure 아키텍처 센터는 잦은 I/O를 지나치게 보완한 결과인 경우가 많다고 하고, 필요한 열만 고르고 WHERE로 거르고 집계를 DB에서 하라고 권합니다. 한 머신의 SQLite 로컬 실행으로 같은 답을 통째로 가져올 때와 DB에 물을 때 DB가 돌려준 바이트와 시간을 비교합니다.",
  tags: ["SQL", "SQLite", "TypeScript", "Go", "Entity Framework", "Rails", "Django"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/extraneous-fetching/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/extraneous-fetching/ExtraneousFetchingStory").then(
      (m) => m.ExtraneousFetchingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/extraneous-fetching/ExtraneousFetchingThumbnail").then(
      (m) => m.ExtraneousFetchingThumbnail,
    ),
  sources: [
    {
      fileName: "products.ts",
      role: "TypeScript (the same answers fetched whole and filtered in the app, or asked of SQLite, with a byte counter; the recorded runs ran it)",
      language: "typescript",
      load: () => import("@/snippets/extraneous-fetching/products.ts?raw"),
    },
    {
      fileName: "products.go",
      role: "Go (product names with WHERE and a column list, and a total with SUM, through database/sql)",
      language: "go",
      load: () => import("@/snippets/extraneous-fetching/products.go?raw"),
    },
    {
      fileName: "extraneous-fetching.sql",
      role: "SQL for SQLite: the schema, a covering index and each query pair; products.test.ts checks the plans with SQLite 3.53.4 (node:sqlite)",
      language: "config",
      load: () => import("@/snippets/extraneous-fetching/extraneous-fetching.sql?raw"),
    },
  ],
};
